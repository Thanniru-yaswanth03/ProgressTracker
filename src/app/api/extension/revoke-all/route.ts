import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { revokeAllUserExtensionSessions } from "@/server/auth/extensionAuth";

/**
 * Revokes all active Chrome extension sessions for the signed-in website user.
 * Called automatically during website logout.
 */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ data: { revokedCount: 0 } });
  }

  try {
    const revokedCount = await revokeAllUserExtensionSessions(user.id, "website_logout");
    return NextResponse.json({ data: { revokedCount } });
  } catch (err) {
    console.error("POST /api/extension/revoke-all error:", err);
    return NextResponse.json(
      { error: "Temporarily unable to revoke extension sessions." },
      { status: 503 }
    );
  }
}
