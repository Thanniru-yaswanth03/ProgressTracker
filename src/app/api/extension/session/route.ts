import {
  authenticateExtensionRequest,
  extensionJsonResponse,
  extensionOptionsResponse,
} from "@/server/auth/extensionAuth";

export function OPTIONS(req: Request) {
  return extensionOptionsResponse(req);
}

export async function GET(req: Request) {
  const authResult = await authenticateExtensionRequest(req);
  if (!authResult.ok) {
    return extensionJsonResponse(
      req,
      { error: authResult.error, code: authResult.code },
      { status: authResult.status }
    );
  }

  return extensionJsonResponse(req, {
    data: {
      user: authResult.user,
      session: authResult.session,
    },
  });
}
