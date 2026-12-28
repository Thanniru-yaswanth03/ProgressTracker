import { z } from "zod";
import {
  authenticateExtensionRequest,
  extensionJsonResponse,
  extensionOptionsResponse,
} from "@/server/auth/extensionAuth";
import { habitService } from "@/server/services/habit.service";
import { ValidationError } from "@/lib/errors";

export function OPTIONS(req: Request) {
  return extensionOptionsResponse(req);
}

export async function GET(req: Request) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(req, { error: auth.error, code: auth.code }, { status: auth.status });
  }

  try {
    const habits = await habitService.getHabits(auth.user.id, { archived: false });
    return extensionJsonResponse(req, { data: habits });
  } catch (err) {
    console.error("GET /api/extension/habits error:", err);
    return extensionJsonResponse(req, { error: "Failed to load habits." }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(req, { error: auth.error, code: auth.code }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return extensionJsonResponse(req, { error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const habit = await habitService.createHabit(
      auth.user.id,
      body as Parameters<typeof habitService.createHabit>[1]
    );
    return extensionJsonResponse(req, { data: habit }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return extensionJsonResponse(
        req,
        { error: err.issues[0]?.message || "Invalid habit input." },
        { status: 400 }
      );
    }
    if (err instanceof ValidationError) {
      return extensionJsonResponse(req, { error: err.message }, { status: 400 });
    }
    console.error("POST /api/extension/habits error:", err);
    return extensionJsonResponse(req, { error: "Failed to create habit." }, { status: 500 });
  }
}
