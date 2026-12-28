import { z } from "zod";
import connectDB from "@/lib/db";
import { ExtensionAuthCode } from "@/models/ExtensionAuthCode";
import { ExtensionSession } from "@/models/ExtensionSession";
import { User } from "@/models/User";
import {
  EXTENSION_ACCESS_TOKEN_TTL_MS,
  EXTENSION_REFRESH_TOKEN_TTL_MS,
  extensionJsonResponse,
  extensionOptionsResponse,
  generateOpaqueToken,
  hashToken,
  isValidExtensionId,
  validateExtensionRedirectUri,
  verifyPkceS256,
} from "@/server/auth/extensionAuth";

const AuthCodeGrantSchema = z.object({
  grant_type: z.literal("authorization_code"),
  code: z.string().trim().min(20).max(256),
  code_verifier: z.string().trim().min(43).max(128),
  extension_id: z.string().trim(),
  redirect_uri: z.string().trim().url(),
});

const RefreshGrantSchema = z.object({
  grant_type: z.literal("refresh_token"),
  refresh_token: z.string().trim().min(20).max(256),
  extension_id: z.string().trim(),
});

const TokenRequestSchema = z.discriminatedUnion("grant_type", [
  AuthCodeGrantSchema,
  RefreshGrantSchema,
]);

export function OPTIONS(req: Request) {
  return extensionOptionsResponse(req);
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return extensionJsonResponse(req, { error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = TokenRequestSchema.safeParse(body);
  if (!parsed.success) {
    return extensionJsonResponse(
      req,
      { error: "Invalid token request parameters." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (!isValidExtensionId(data.extension_id)) {
    return extensionJsonResponse(
      req,
      { error: "Invalid Chrome extension identifier." },
      { status: 400 }
    );
  }

  try {
    await connectDB();
    const now = new Date();

    if (data.grant_type === "authorization_code") {
      if (!validateExtensionRedirectUri(data.extension_id, data.redirect_uri)) {
        return extensionJsonResponse(
          req,
          { error: "Redirect URI does not match extension identity." },
          { status: 400 }
        );
      }

      const codeHash = hashToken(data.code);

      // Atomic single-use consumption prevents replay attacks
      const authCode = await ExtensionAuthCode.findOneAndUpdate(
        {
          codeHash,
          extensionId: data.extension_id,
          redirectUri: data.redirect_uri,
          usedAt: null,
          expiresAt: { $gt: now },
        },
        { $set: { usedAt: now } },
        { returnDocument: "after" }
      ).exec();

      if (!authCode) {
        return extensionJsonResponse(
          req,
          { error: "Authorization code is invalid, expired, or already used.", code: "invalid_grant" },
          { status: 401 }
        );
      }

      // Verify PKCE S256 using timing-safe comparison
      if (!verifyPkceS256(data.code_verifier, authCode.codeChallenge)) {
        return extensionJsonResponse(
          req,
          { error: "PKCE verification failed.", code: "invalid_grant" },
          { status: 401 }
        );
      }

      const user = await User.findById(authCode.userId)
        .select("_id email name")
        .exec();

      if (!user) {
        return extensionJsonResponse(
          req,
          { error: "User account not found.", code: "invalid_grant" },
          { status: 401 }
        );
      }

      const accessToken = generateOpaqueToken(32);
      const refreshToken = generateOpaqueToken(48);
      const accessExpiresAt = new Date(now.getTime() + EXTENSION_ACCESS_TOKEN_TTL_MS);
      const refreshExpiresAt = new Date(now.getTime() + EXTENSION_REFRESH_TOKEN_TTL_MS);

      const session = await ExtensionSession.create({
        userId: user._id,
        extensionId: authCode.extensionId,
        deviceLabel: "Chrome Extension",
        scope: authCode.scope,
        accessTokenHash: hashToken(accessToken),
        refreshTokenHash: hashToken(refreshToken),
        accessExpiresAt,
        refreshExpiresAt,
        lastUsedAt: now,
        revokedAt: null,
        revokeReason: null,
      });

      return extensionJsonResponse(req, {
        data: {
          accessToken,
          refreshToken,
          accessExpiresAt: accessExpiresAt.toISOString(),
          refreshExpiresAt: refreshExpiresAt.toISOString(),
          scope: session.scope,
          sessionId: session._id.toString(),
          user: {
            id: user._id.toString(),
            name: user.name || "User",
            email: user.email,
          },
        },
      });
    }

    // grant_type === "refresh_token"
    const oldRefreshHash = hashToken(data.refresh_token);
    const existing = await ExtensionSession.findOne({
      refreshTokenHash: oldRefreshHash,
    }).exec();

    if (!existing) {
      return extensionJsonResponse(
        req,
        { error: "Refresh token is invalid or has already been rotated.", code: "invalid_grant" },
        { status: 401 }
      );
    }

    if (existing.extensionId !== data.extension_id) {
      return extensionJsonResponse(
        req,
        { error: "Extension identity mismatch.", code: "invalid_grant" },
        { status: 401 }
      );
    }

    if (existing.revokedAt) {
      return extensionJsonResponse(
        req,
        { error: "Session has been revoked. Please reconnect.", code: "session_revoked" },
        { status: 401 }
      );
    }

    if (existing.refreshExpiresAt <= now) {
      return extensionJsonResponse(
        req,
        { error: "Session expired. Please reconnect.", code: "session_revoked" },
        { status: 401 }
      );
    }

    const user = await User.findById(existing.userId)
      .select("_id email name")
      .exec();

    if (!user) {
      return extensionJsonResponse(
        req,
        { error: "Account not found.", code: "invalid_grant" },
        { status: 401 }
      );
    }

    // Atomic refresh token rotation (prevents concurrent reuse)
    const nextAccessToken = generateOpaqueToken(32);
    const nextRefreshToken = generateOpaqueToken(48);
    const accessExpiresAt = new Date(now.getTime() + EXTENSION_ACCESS_TOKEN_TTL_MS);
    const refreshExpiresAt = new Date(now.getTime() + EXTENSION_REFRESH_TOKEN_TTL_MS);

    const rotated = await ExtensionSession.findOneAndUpdate(
      {
        _id: existing._id,
        refreshTokenHash: oldRefreshHash,
        revokedAt: null,
      },
      {
        $set: {
          accessTokenHash: hashToken(nextAccessToken),
          refreshTokenHash: hashToken(nextRefreshToken),
          accessExpiresAt,
          refreshExpiresAt,
          lastUsedAt: now,
        },
      },
      { returnDocument: "after" }
    ).exec();

    if (!rotated) {
      // Concurrent replay detected — revoke session to protect user account
      await ExtensionSession.updateOne(
        { _id: existing._id, revokedAt: null },
        { $set: { revokedAt: now, revokeReason: "refresh_reuse" } }
      ).exec();
      return extensionJsonResponse(
        req,
        { error: "Session invalidated due to concurrent token reuse.", code: "session_revoked" },
        { status: 401 }
      );
    }

    return extensionJsonResponse(req, {
      data: {
        accessToken: nextAccessToken,
        refreshToken: nextRefreshToken,
        accessExpiresAt: accessExpiresAt.toISOString(),
        refreshExpiresAt: refreshExpiresAt.toISOString(),
        scope: rotated.scope,
        sessionId: rotated._id.toString(),
        user: {
          id: user._id.toString(),
          name: user.name || "User",
          email: user.email,
        },
      },
    });
  } catch (err) {
    console.error("POST /api/extension/token transient error:", err);
    return extensionJsonResponse(
      req,
      { error: "Temporarily unable to process token request. Please retry.", code: "service_unavailable" },
      { status: 503 }
    );
  }
}
