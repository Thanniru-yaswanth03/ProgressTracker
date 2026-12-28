import crypto from "node:crypto";
import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { ExtensionSession } from "@/models/ExtensionSession";
import { User } from "@/models/User";

export const EXTENSION_AUTH_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const EXTENSION_ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
export const EXTENSION_REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const DEFAULT_EXTENSION_SCOPE = "today:read tasks:write habits:write focus:write";

const CHROME_EXTENSION_ID_RE = /^[a-p]{32}$/;
const CHROME_EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/([a-p]{32})$/;
const PKCE_CHALLENGE_RE = /^[A-Za-z0-9\-_]{43,128}$/;

export function isValidExtensionId(extensionId: string): boolean {
  return CHROME_EXTENSION_ID_RE.test(extensionId);
}

/**
 * Strictly validates that redirectUri belongs to the exact Chrome extension identity
 * via Chrome's official chromiumapp.org identity callback domain.
 */
export function validateExtensionRedirectUri(
  extensionId: string,
  redirectUri: string
): boolean {
  if (!isValidExtensionId(extensionId)) return false;
  try {
    const parsed = new URL(redirectUri);
    if (parsed.protocol !== "https:") return false;
    const expectedHost = `${extensionId}.chromiumapp.org`;
    if (parsed.hostname !== expectedHost) return false;
    if (parsed.port !== "") return false;
    if (parsed.username !== "" || parsed.password !== "") return false;
    return true;
  } catch {
    return false;
  }
}

export function isValidPkceChallenge(challenge: string): boolean {
  return PKCE_CHALLENGE_RE.test(challenge);
}

export function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function computeS256Challenge(codeVerifier: string): string {
  return crypto.createHash("sha256").update(codeVerifier, "ascii").digest("base64url");
}

export function verifyPkceS256(codeVerifier: string, storedChallenge: string): boolean {
  if (!codeVerifier || codeVerifier.length < 43 || codeVerifier.length > 128) {
    return false;
  }
  const computed = computeS256Challenge(codeVerifier);
  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(storedChallenge, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Strict CORS headers for Chrome extension origins only. Never returns wildcard "*".
 */
export function getExtensionCorsHeaders(req: Request): HeadersInit {
  const origin = req.headers.get("origin") || "";
  if (CHROME_EXTENSION_ORIGIN_RE.test(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "600",
      Vary: "Origin",
    };
  }
  return { Vary: "Origin" };
}

export function extensionJsonResponse(
  req: Request,
  body: unknown,
  init?: ResponseInit
): NextResponse {
  const corsHeaders = getExtensionCorsHeaders(req);
  return NextResponse.json(body, {
    ...init,
    headers: {
      ...corsHeaders,
      ...(init?.headers || {}),
    },
  });
}

export function extensionOptionsResponse(req: Request): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: getExtensionCorsHeaders(req),
  });
}

export type ExtensionAuthResult =
  | {
      ok: true;
      user: { id: string; email: string; name: string };
      session: {
        id: string;
        extensionId: string;
        scope: string;
        accessExpiresAt: string;
        refreshExpiresAt: string;
        lastUsedAt: string;
      };
    }
  | {
      ok: false;
      status: 401 | 503;
      code: "missing_token" | "invalid_token" | "token_expired" | "session_revoked" | "service_unavailable";
      error: string;
    };

/**
 * Authenticates an API request bearing an opaque extension access token.
 * Distinguishes explicit 401 auth errors from 503 transient DB failures so clients
 * never wipe a valid session during temporary outages.
 */
export async function authenticateExtensionRequest(
  req: Request
): Promise<ExtensionAuthResult> {
  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      code: "missing_token",
      error: "Missing Bearer authorization token.",
    };
  }

  const rawToken = authHeader.slice(7).trim();
  if (!rawToken || rawToken.length < 20) {
    return {
      ok: false,
      status: 401,
      code: "invalid_token",
      error: "Invalid access token format.",
    };
  }

  try {
    await connectDB();
    const tokenHash = hashToken(rawToken);
    const session = await ExtensionSession.findOne({ accessTokenHash: tokenHash }).exec();

    if (!session) {
      return {
        ok: false,
        status: 401,
        code: "invalid_token",
        error: "Session not found or invalid token.",
      };
    }

    if (session.revokedAt) {
      return {
        ok: false,
        status: 401,
        code: "session_revoked",
        error: "Extension session has been revoked. Please reconnect.",
      };
    }

    const now = new Date();
    if (session.refreshExpiresAt <= now) {
      return {
        ok: false,
        status: 401,
        code: "session_revoked",
        error: "Extension session has expired. Please reconnect.",
      };
    }

    if (session.accessExpiresAt <= now) {
      return {
        ok: false,
        status: 401,
        code: "token_expired",
        error: "Access token expired. Refresh required.",
      };
    }

    const user = await User.findById(session.userId)
      .select("_id email name")
      .exec();

    if (!user) {
      return {
        ok: false,
        status: 401,
        code: "invalid_token",
        error: "Associated user account no longer exists.",
      };
    }

    // Best-effort lastUsedAt update (do not fail valid auth if write hiccups)
    ExtensionSession.updateOne(
      { _id: session._id },
      { $set: { lastUsedAt: now } }
    )
      .exec()
      .catch(() => {});

    return {
      ok: true,
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name || "User",
      },
      session: {
        id: session._id.toString(),
        extensionId: session.extensionId,
        scope: session.scope,
        accessExpiresAt: session.accessExpiresAt.toISOString(),
        refreshExpiresAt: session.refreshExpiresAt.toISOString(),
        lastUsedAt: now.toISOString(),
      },
    };
  } catch (err) {
    console.error("authenticateExtensionRequest transient error:", err);
    return {
      ok: false,
      status: 503,
      code: "service_unavailable",
      error: "Temporarily unable to verify session. Please retry.",
    };
  }
}

/**
 * Revokes all active extension sessions for a given user (called on website logout).
 */
export async function revokeAllUserExtensionSessions(
  userId: string,
  reason: "website_logout" | "manual_revoke" = "website_logout"
): Promise<number> {
  await connectDB();
  const res = await ExtensionSession.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokeReason: reason } }
  ).exec();
  return res.modifiedCount || 0;
}
