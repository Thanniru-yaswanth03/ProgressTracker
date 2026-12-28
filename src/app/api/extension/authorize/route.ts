import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { getCurrentUser } from "@/server/auth/session";
import { ExtensionAuthCode } from "@/models/ExtensionAuthCode";
import {
  DEFAULT_EXTENSION_SCOPE,
  EXTENSION_AUTH_CODE_TTL_MS,
  generateOpaqueToken,
  hashToken,
  isValidExtensionId,
  isValidPkceChallenge,
  validateExtensionRedirectUri,
} from "@/server/auth/extensionAuth";

const AuthorizeSchema = z.object({
  extensionId: z.string().trim(),
  redirectUri: z.string().trim().url(),
  codeChallenge: z.string().trim(),
  codeChallengeMethod: z.literal("S256"),
  state: z.string().trim().min(16, "Invalid state nonce").max(256),
  scope: z.string().trim().max(200).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required. Please sign in to ProgressTracker." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AuthorizeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid authorization request parameters." },
      { status: 400 }
    );
  }

  const { extensionId, redirectUri, codeChallenge, state } = parsed.data;

  if (!isValidExtensionId(extensionId)) {
    return NextResponse.json(
      { error: "Invalid Chrome extension identifier." },
      { status: 400 }
    );
  }

  if (!validateExtensionRedirectUri(extensionId, redirectUri)) {
    return NextResponse.json(
      { error: "Redirect URI does not match the Chrome extension identity." },
      { status: 400 }
    );
  }

  if (!isValidPkceChallenge(codeChallenge)) {
    return NextResponse.json(
      { error: "Invalid PKCE code challenge." },
      { status: 400 }
    );
  }

  try {
    await connectDB();

    const rawCode = generateOpaqueToken(32);
    const codeHash = hashToken(rawCode);
    const expiresAt = new Date(Date.now() + EXTENSION_AUTH_CODE_TTL_MS);

    await ExtensionAuthCode.create({
      codeHash,
      userId: new mongoose.Types.ObjectId(user.id),
      extensionId,
      redirectUri,
      codeChallenge,
      codeChallengeMethod: "S256",
      state,
      scope: DEFAULT_EXTENSION_SCOPE,
      usedAt: null,
      expiresAt,
    });

    const target = new URL(redirectUri);
    target.searchParams.set("code", rawCode);
    target.searchParams.set("state", state);

    return NextResponse.json({
      data: {
        redirectUrl: target.toString(),
        expiresAt: expiresAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("POST /api/extension/authorize error:", err);
    return NextResponse.json(
      { error: "Temporarily unable to issue authorization code. Please retry." },
      { status: 503 }
    );
  }
}
