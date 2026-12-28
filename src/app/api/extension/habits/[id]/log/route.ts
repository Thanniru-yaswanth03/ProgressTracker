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

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(req, { error: auth.error, code: auth.code }, { status: auth.status });
  }

  const { id } = await context.params;
  let dateStr: string | undefined;
  try {
    const body = (await req.json().catch(() => null)) as { date?: string } | null;
    if (body && typeof body.date === "string" && body.date.trim()) {
      dateStr = body.date.trim();
    }
  } catch {
    // Optional body
  }

  try {
    const result = await habitService.toggleHabitLog(id, auth.user.id, dateStr);
    return extensionJsonResponse(req, { data: result });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return extensionJsonResponse(req, { error: "Habit not found." }, { status: 404 });
    }
    if (err instanceof ValidationError) {
      return extensionJsonResponse(req, { error: err.message }, { status: 400 });
    }
    console.error("POST /api/extension/habits/[id]/log error:", err);
    return extensionJsonResponse(req, { error: "Failed to toggle habit check-in." }, { status: 500 });
  }
}
