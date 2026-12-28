import { z } from "zod";
import {
  authenticateExtensionRequest,
  extensionJsonResponse,
  extensionOptionsResponse,
} from "@/server/auth/extensionAuth";
import { habitService } from "@/server/services/habit.service";
import { NotFoundError, ValidationError } from "@/lib/errors";

export function OPTIONS(req: Request) {
  return extensionOptionsResponse(req);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(req, { error: auth.error, code: auth.code }, { status: auth.status });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return extensionJsonResponse(req, { error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const habit = await habitService.updateHabit(
      id,
      auth.user.id,
      body as Parameters<typeof habitService.updateHabit>[2]
    );
    return extensionJsonResponse(req, { data: habit });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return extensionJsonResponse(
        req,
        { error: err.issues[0]?.message || "Invalid habit update." },
        { status: 400 }
      );
    }
    if (err instanceof NotFoundError) {
      return extensionJsonResponse(req, { error: "Habit not found." }, { status: 404 });
    }
    if (err instanceof ValidationError) {
      return extensionJsonResponse(req, { error: err.message }, { status: 400 });
    }
    console.error("PATCH /api/extension/habits/[id] error:", err);
    return extensionJsonResponse(req, { error: "Failed to update habit." }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(req, { error: auth.error, code: auth.code }, { status: auth.status });
  }

  const { id } = await context.params;
  try {
    await habitService.deleteHabit(id, auth.user.id);
    return extensionJsonResponse(req, { data: { deleted: true } });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return extensionJsonResponse(req, { error: "Habit not found." }, { status: 404 });
    }
    console.error("DELETE /api/extension/habits/[id] error:", err);
    return extensionJsonResponse(req, { error: "Failed to delete habit." }, { status: 500 });
  }
}
