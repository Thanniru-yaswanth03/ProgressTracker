import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth/session";
import {
  focusTimerService,
  FocusTimerActionSchema,
} from "@/server/services/focusTimer.service";
import { ValidationError } from "@/lib/errors";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snapshot = await focusTimerService.getTimer(user.id);
    return NextResponse.json({ data: snapshot });
  } catch (err) {
    console.error("GET /api/focus-timer error:", err);
    return NextResponse.json(
      { error: "Failed to load focus timer." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = FocusTimerActionSchema.parse(body);
    const result = await focusTimerService.applyAction(user.id, parsed, "web");
    return NextResponse.json({ data: result });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message || "Invalid timer action." },
        { status: 400 }
      );
    }
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("POST /api/focus-timer error:", err);
    return NextResponse.json(
      { error: "Failed to update focus timer." },
      { status: 500 }
    );
  }
}
