import {
  authenticateExtensionRequest,
  extensionJsonResponse,
  extensionOptionsResponse,
} from "@/server/auth/extensionAuth";
import { taskService } from "@/server/services/task.service";
import { NotFoundError } from "@/lib/errors";
import { TaskStatus } from "@/types";

export function OPTIONS(req: Request) {
  return extensionOptionsResponse(req);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(req, { error: auth.error, code: auth.code }, { status: auth.status });
  }

  const { id } = await context.params;
  let targetStatus: TaskStatus | undefined;
  try {
    const body = (await req.json().catch(() => null)) as { status?: string } | null;
    if (body?.status === "completed" || body?.status === "pending") {
      targetStatus = body.status;
    }
  } catch {
    // Optional body
  }

  try {
    const task = await taskService.toggleTaskStatus(id, auth.user.id, targetStatus);
    return extensionJsonResponse(req, { data: task });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return extensionJsonResponse(req, { error: "Task not found." }, { status: 404 });
    }
    console.error("POST /api/extension/tasks/[id]/toggle error:", err);
    return extensionJsonResponse(req, { error: "Failed to toggle task." }, { status: 500 });
  }
}
