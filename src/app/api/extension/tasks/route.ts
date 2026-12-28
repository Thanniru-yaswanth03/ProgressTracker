import { z } from "zod";
import {
  authenticateExtensionRequest,
  extensionJsonResponse,
  extensionOptionsResponse,
} from "@/server/auth/extensionAuth";
import { taskService } from "@/server/services/task.service";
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
    const tasks = await taskService.getTasks(auth.user.id);
    return extensionJsonResponse(req, { data: tasks });
  } catch (err) {
    console.error("GET /api/extension/tasks error:", err);
    return extensionJsonResponse(req, { error: "Failed to load tasks." }, { status: 503 });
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
    const task = await taskService.createTask(auth.user.id, body as Parameters<typeof taskService.createTask>[1]);
    return extensionJsonResponse(req, { data: task }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return extensionJsonResponse(
        req,
        { error: err.issues[0]?.message || "Invalid task input." },
        { status: 400 }
      );
    }
    if (err instanceof ValidationError) {
      return extensionJsonResponse(req, { error: err.message }, { status: 400 });
    }
    console.error("POST /api/extension/tasks error:", err);
    return extensionJsonResponse(req, { error: "Failed to create task." }, { status: 500 });
  }
}
