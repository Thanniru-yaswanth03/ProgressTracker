import connectDB from "@/lib/db";
import { ExtensionSession } from "@/models/ExtensionSession";
import {
  extensionJsonResponse,
  extensionOptionsResponse,
  hashToken,
} from "@/server/auth/extensionAuth";

export function OPTIONS(req: Request) {
  return extensionOptionsResponse(req);
}

export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization") || "";
  const rawAccess = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  let rawRefresh = "";
  try {
    const body = (await req.json().catch(() => null)) as { refresh_token?: string } | null;
    if (body && typeof body.refresh_token === "string") {
      rawRefresh = body.refresh_token.trim();
    }
  } catch {
    // Ignore optional body parse error
  }

  if (!rawAccess && !rawRefresh) {
    return extensionJsonResponse(req, { data: { revoked: false } });
  }

  try {
    await connectDB();
    const orFilters: Array<Record<string, string>> = [];
    if (rawAccess) orFilters.push({ accessTokenHash: hashToken(rawAccess) });
    if (rawRefresh) orFilters.push({ refreshTokenHash: hashToken(rawRefresh) });

    const res = await ExtensionSession.updateMany(
      { $or: orFilters, revokedAt: null },
      { $set: { revokedAt: new Date(), revokeReason: "user_logout" } }
    ).exec();

    return extensionJsonResponse(req, {
      data: { revoked: (res.modifiedCount || 0) > 0 },
    });
  } catch (err) {
    console.error("POST /api/extension/logout error:", err);
    return extensionJsonResponse(
      req,
      { error: "Temporarily unable to revoke extension session." },
      { status: 503 }
    );
  }
}
