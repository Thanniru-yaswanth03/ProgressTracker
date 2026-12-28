import { z } from "zod";
import {
  authenticateExtensionRequest,
  extensionJsonResponse,
  extensionOptionsResponse,
} from "@/server/auth/extensionAuth";
import { taskService } from "@/server/services/task.service";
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
    const task = await taskService.updateTask(
      id,
      auth.user.id,
      body as Parameters<typeof taskService.updateTask>[2]
    );
    return extensionJsonResponse(req, { data: task });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return extensionJsonResponse(
        req,
        { error: err.issues[0]?.message || "Invalid task update." },
        { status: 400 }
      );
    }
    if (err instanceof NotFoundError) {
      return extensionJsonResponse(req, { error: "Task not found." }, { status: 404 });
    }
    if (err instanceof ValidationError) {
      return extensionJsonResponse(req, { error: err.message }, { status: 400 });
    }
    console.error("PATCH /api/extension/tasks/[id] error:", err);
    return extensionJsonResponse(req, { error: "Failed to update task." }, { status: 500 });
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
    await taskService.deleteTask(id, auth.user.id);
    return extensionJsonResponse(req, { data: { deleted: true } });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return extensionJsonResponse(req, { error: "Task not found." }, { status: 404 });
    }
    console.error("DELETE /api/extension/tasks/[id] error:", err);
    return extensionJsonResponse(req, { error: "Failed to delete task." }, { status: 500 });
  }
}
