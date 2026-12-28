import { z } from "zod";
import {
  authenticateExtensionRequest,
  extensionJsonResponse,
  extensionOptionsResponse,
} from "@/server/auth/extensionAuth";
import {
  focusTimerService,
  FocusTimerActionSchema,
} from "@/server/services/focusTimer.service";
import { ValidationError } from "@/lib/errors";

export function OPTIONS(req: Request) {
  return extensionOptionsResponse(req);
}

export async function GET(req: Request) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(
      req,
      { error: auth.error, code: auth.code },
      { status: auth.status }
    );
  }

  try {
    const snapshot = await focusTimerService.getTimer(auth.user.id);
    return extensionJsonResponse(req, { data: snapshot });
  } catch (err) {
    console.error("GET /api/extension/focus-timer error:", err);
    return extensionJsonResponse(
      req,
      { error: "Temporarily unable to load focus timer.", code: "service_unavailable" },
      { status: 503 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(
      req,
      { error: auth.error, code: auth.code },
      { status: auth.status }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return extensionJsonResponse(req, { error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const parsed = FocusTimerActionSchema.parse(body);
    const result = await focusTimerService.applyAction(auth.user.id, parsed, "extension");
    return extensionJsonResponse(req, { data: result });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return extensionJsonResponse(
        req,
        { error: err.issues[0]?.message || "Invalid timer action." },
        { status: 400 }
      );
    }
    if (err instanceof ValidationError) {
      return extensionJsonResponse(req, { error: err.message }, { status: 400 });
    }
    console.error("POST /api/extension/focus-timer error:", err);
    return extensionJsonResponse(
      req,
      { error: "Failed to update focus timer." },
      { status: 500 }
    );
  }
}
