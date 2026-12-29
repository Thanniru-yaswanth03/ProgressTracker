import { taskService } from "@/server/services/task.service";
import { habitService } from "@/server/services/habit.service";
import { goalService } from "@/server/services/goal.service";
import { analyticsService } from "@/server/services/analytics.service";
import { dashboardService } from "@/server/services/dashboard.service";
import { sectionService } from "@/server/services/section.service";
import { formatDateKey, getHourInTimeZone } from "@/server/services/streak.service";
import { AppError, ValidationError } from "@/lib/errors";
import {
  AIResponseDTO,
  AIPriorityItem,
  AIQuickInsightsDTO,
  TaskDTO,
  HabitDTO,
  GoalDTO,
} from "@/types";
import mongoose from "mongoose";

const DEFAULT_MODEL = "openrouter/free";
const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

interface UserAIContext {
  currentDate: string;
  dayOfWeek: string;
  userSummary: {
    totalPendingTasks: number;
    totalCompletedTasks: number;
    totalActiveHabits: number;
    totalGoals: number;
    todayFocusMinutes: number;
    weeklyFocusMinutes: number;
    dailyCompletionRate: number;
  };
  tasks: {
    overdue: Array<{
      id: string;
      title: string;
      description?: string;
      priority: string;
      section?: string;
      dueDate: string;
      daysOverdue: number;
    }>;
    dueToday: Array<{
      id: string;
      title: string;
      description?: string;
      priority: string;
      section?: string;
    }>;
    upcoming: Array<{
      id: string;
      title: string;
      description?: string;
      priority: string;
      section?: string;
      dueDate: string;
    }>;
    noDueDate: Array<{
      id: string;
      title: string;
      description?: string;
      priority: string;
      section?: string;
    }>;
    recentlyCompleted: Array<{
      id: string;
      title: string;
      section?: string;
      completedAt: string;
    }>;
  };
  habits: Array<{
    id: string;
    title: string;
    frequency: string;
    section?: string;
    currentStreak: number;
    longestStreak: number;
    isCompletedToday: boolean;
    completionRatePast30Days: number;
  }>;
  goals: Array<{
    id: string;
    title: string;
    description?: string;
    section?: string;
    currentValue: number;
    targetValue: number;
    unit: string;
    progressPercentage: number;
    targetDate?: string | null;
    daysRemaining?: number | null;
    status: string;
  }>;
  weeklyPerformance: {
    past7DaysMetrics: Array<{
      date: string;
      dayLabel: string;
      tasksCompleted: number;
      habitsCompleted: number;
      focusMinutes: number;
    }>;
    totalTasksCompleted7Days: number;
    totalHabitsCompleted7Days: number;
    totalFocusMinutes7Days: number;
    activeDaysCount7Days: number;
  };
  topFocusTags: Array<{ tag: string; focusMinutes: number }>;
}

export const aiService = {
  /**
   * Concurrently aggregates and pre-computes domain facts for the authenticated user.
   * Strips all internal secrets, passwords, and raw database identifiers.
   */
  async buildUserProgressContext(userId: string): Promise<UserAIContext> {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ValidationError("Invalid user ID");
    }

    const todayDate = formatDateKey(new Date());
    const now = new Date();
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const dayOfWeek = dayNames[now.getDay()];

    // Concurrently retrieve data from existing verified services
    const [allTasks, habits, goals, analytics, dashboardData, sections] =
      await Promise.all([
        taskService.getTasks(userId),
        habitService.getHabits(userId, { archived: false }),
        goalService.getGoals(userId),
        analyticsService.getAnalytics(userId),
        dashboardService.getDashboardData(userId),
        sectionService.getSections(userId),
      ]);

    const sectionNameMap = new Map<string, string>();
    sections.forEach((s) => sectionNameMap.set(s.id, s.name));

    // Categorize tasks based on due date and status
    const overdueTasks: UserAIContext["tasks"]["overdue"] = [];
    const dueTodayTasks: UserAIContext["tasks"]["dueToday"] = [];
    const upcomingTasks: UserAIContext["tasks"]["upcoming"] = [];
    const noDueDateTasks: UserAIContext["tasks"]["noDueDate"] = [];
    const recentlyCompletedTasks: UserAIContext["tasks"]["recentlyCompleted"] = [];

    const todayStart = new Date(`${todayDate}T00:00:00.000Z`);

    allTasks.forEach((t: TaskDTO) => {
      const sectionName = t.sectionId ? sectionNameMap.get(t.sectionId) || undefined : undefined;

      if (t.status === "completed") {
        if (t.completedAt) {
          recentlyCompletedTasks.push({
            id: t.id,
            title: t.title,
            section: sectionName,
            completedAt: t.completedAt,
          });
        }
        return;
      }

      // Pending task
      if (!t.dueDate) {
        noDueDateTasks.push({
          id: t.id,
          title: t.title,
          description: t.description || undefined,
          priority: t.priority,
          section: sectionName,
        });
      } else {
        const due = new Date(t.dueDate);
        const dueDateKey = formatDateKey(due);

        if (dueDateKey < todayDate) {
          const diffMs = todayStart.getTime() - new Date(`${dueDateKey}T00:00:00.000Z`).getTime();
          const daysOverdue = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
          overdueTasks.push({
            id: t.id,
            title: t.title,
            description: t.description || undefined,
            priority: t.priority,
            section: sectionName,
            dueDate: t.dueDate,
            daysOverdue,
          });
        } else if (dueDateKey === todayDate) {
          dueTodayTasks.push({
            id: t.id,
            title: t.title,
            description: t.description || undefined,
            priority: t.priority,
            section: sectionName,
          });
        } else {
          upcomingTasks.push({
            id: t.id,
            title: t.title,
            description: t.description || undefined,
            priority: t.priority,
            section: sectionName,
            dueDate: t.dueDate,
          });
        }
      }
    });

    // Format habits
    const formattedHabits = habits.map((h: HabitDTO) => {
      const secName = h.sectionId ? sectionNameMap.get(h.sectionId) || undefined : undefined;
      return {
        id: h.id,
        title: h.title,
        frequency: h.frequency,
        section: secName,
        currentStreak: h.streak.currentStreak,
        longestStreak: h.streak.longestStreak,
        isCompletedToday: h.streak.isCompletedToday,
        completionRatePast30Days: h.streak.completionRate || 0,
      };
    });

    // Format goals
    const formattedGoals = goals.map((g: GoalDTO) => {
      const secName = g.sectionId ? sectionNameMap.get(g.sectionId) || undefined : undefined;
      return {
        id: g.id,
        title: g.title,
        description: g.description || undefined,
        section: secName,
        currentValue: g.currentValue,
        targetValue: g.targetValue,
        unit: g.unit,
        progressPercentage: g.progressPercentage,
        targetDate: g.targetDate || null,
        daysRemaining: g.daysRemaining ?? null,
        status: g.status,
      };
    });

    return {
      currentDate: todayDate,
      dayOfWeek,
      userSummary: {
        totalPendingTasks: allTasks.filter((t) => t.status === "pending").length,
        totalCompletedTasks: allTasks.filter((t) => t.status === "completed").length,
        totalActiveHabits: habits.length,
        totalGoals: goals.length,
        todayFocusMinutes: dashboardData.todayActivitiesMinutes,
        weeklyFocusMinutes: analytics.weeklyOverview.totalFocusMinutes,
        dailyCompletionRate: dashboardData.dailyCompletionRate,
      },
      tasks: {
        overdue: overdueTasks,
        dueToday: dueTodayTasks,
        upcoming: upcomingTasks.slice(0, 15),
        noDueDate: noDueDateTasks.slice(0, 20),
        recentlyCompleted: recentlyCompletedTasks.slice(0, 10),
      },
      habits: formattedHabits,
      goals: formattedGoals,
      weeklyPerformance: {
        past7DaysMetrics: analytics.weeklyOverview.days.map((d) => ({
          date: d.date,
          dayLabel: d.dayLabel,
          tasksCompleted: d.tasksCompleted,
          habitsCompleted: d.habitsCompleted,
          focusMinutes: d.activityMinutes,
        })),
        totalTasksCompleted7Days: analytics.weeklyOverview.totalTasksCompleted,
        totalHabitsCompleted7Days: analytics.weeklyOverview.totalHabitsCompleted,
        totalFocusMinutes7Days: analytics.weeklyOverview.totalFocusMinutes,
        activeDaysCount7Days: analytics.weeklyOverview.activeDaysCount,
      },
      topFocusTags: analytics.activityStats.topTags.map((t) => ({
        tag: t.tag,
        focusMinutes: t.focusMinutes,
      })),
    };
  },

  /**
   * Main conversational interface.
   * Fetches the user's live context, injects strict grounding and prioritization instructions,
   * calls OpenRouter server-side, and parses the structured response.
   */
  async chatWithAssistant(
    userId: string,
    messages: Array<{ role: "user" | "assistant"; content: string }>
  ): Promise<AIResponseDTO> {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ValidationError("Invalid user session");
    }

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      throw new ValidationError("At least one message is required");
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey || apiKey.trim() === "" || apiKey === "your_openrouter_api_key_here") {
      throw new ValidationError(
        "OpenRouter API key is not configured on the server. Please set OPENROUTER_API_KEY in your environment."
      );
    }

    // 1. Build live user context
    const userContext = await this.buildUserProgressContext(userId);

    // 2. Formulate system prompt
    const systemPrompt = `You are the ProgressTracker AI Assistant — an intelligent, analytical, honest, and highly practical personal productivity partner.
You are embedded directly inside the user's personal ProgressTracker application.

TODAY'S DATE: ${userContext.currentDate} (${userContext.dayOfWeek})

AUTHENTICATED USER'S LIVE DATA CONTEXT:
${JSON.stringify(userContext)}

CORE PRINCIPLES & RULES:
1. GROUNDING & HONESTY:
   - Base all statements, statistics, recommendations, and priorities ONLY on the actual data provided above.
   - NEVER hallucinate or invent tasks, habits, goals, deadlines, completion history, or numbers.
   - If the user asks about something not present in their data (e.g. "How is my workout goal?" when no workout goal exists), explicitly state that no such goal exists in their data.
   - If the user has 0 tasks or 0 habits, acknowledge it clearly and suggest creating one in the app instead of making up hypothetical tasks.

2. INTELLIGENT TASK PRIORITIZATION:
   - When asked what to work on, what to prioritize, or what to plan, evaluate tasks using:
     a) Overdue status (tasks overdue have highest urgency)
     b) Proximity of due dates (tasks due today or tomorrow)
     c) Goal alignment (tasks that advance in-progress goals)
     d) Priority levels (urgent > high > medium > low)
     e) Available user time (e.g. if the user says "I have 30 minutes", pick tasks that can realistically be done in 30 mins; if user has 3 hours, build a larger realistic sequence).
     f) Streak preservation (completing habits that risk breaking an active streak).
   - Explain the specific WHY for each recommendation. (e.g., "Finish Binary Trees first because it is overdue by 2 days and directly aligns with your DSA goal").
   - Do NOT overwhelm the user with an unrealistic workload.

3. CONCISE & ACTIONABLE:
   - Be analytical, crisp, and direct. Keep the 'answer' field focused and under 250 words (2-3 concise paragraphs or bullet points). Avoid filler, fluff, or lengthy essays.

4. STRUCTURED JSON OUTPUT:
You MUST respond with a valid JSON object matching this exact schema:
{
  "answer": "Concise, nicely formatted markdown answer addressing the user's specific prompt (under 250 words).",
  "summary": "Crisp 1-2 sentence executive summary of the advice or analysis.",
  "priorities": [
    {
      "taskId": "task-id-if-existing-in-data-or-empty-string",
      "taskTitle": "Exact task title from data or suggested action",
      "priority": "critical" | "high" | "medium" | "low",
      "reason": "Clear explanation why this is prioritized now",
      "estimatedMinutes": 30
    }
  ],
  "insights": [
    "Key analytical observation based on real user numbers (e.g. 'You completed 12 tasks this week, up 20% vs last week')"
  ],
  "warnings": [
    "Urgent risk callout (e.g. 'You have 2 overdue tasks' or 'Your 5-day habit streak is at risk today')"
  ],
  "suggestedActions": [
    "Direct concrete next step"
  ]
}

Return ONLY raw JSON. No markdown backticks wrapping the whole JSON response if possible.`;

    const configuredModel = process.env.OPENROUTER_MODEL || DEFAULT_MODEL;
    // Map obsolete/retired free model slugs or stalled models to the default free router
    const normalizedConfigured =
      configuredModel === "minimax/minimax-m3:free" ||
      configuredModel === "nvidia/nemotron-3.5-lightning:free"
        ? DEFAULT_MODEL
        : configuredModel;

    // Keep fallback chain concise so users never wait through 6 serial timeouts
    const candidateModels = Array.from(
      new Set([
        normalizedConfigured,
        DEFAULT_MODEL,
        "google/gemma-4-26b-a4b-it:free",
      ])
    ).slice(0, 3);

    const requestStart = Date.now();
    const OVERALL_BUDGET_MS = 18000;
    const PER_MODEL_TIMEOUT_MS = 8500;
    let lastError: unknown = null;

    for (let i = 0; i < candidateModels.length; i++) {
      const elapsed = Date.now() - requestStart;
      const remainingBudget = OVERALL_BUDGET_MS - elapsed;
      if (remainingBudget < 1500) {
        lastError = new AppError(
          "The AI model is taking longer than usual. Please try again in a moment.",
          504
        );
        break;
      }

      const currentModel = candidateModels[i];
      const hasFallback = i < candidateModels.length - 1;
      const attemptTimeoutMs = Math.min(PER_MODEL_TIMEOUT_MS, remainingBudget);

      // 3. Format messages payload for OpenRouter
      const chatPayload: Record<string, unknown> = {
        model: currentModel,
        max_tokens: 900,
        messages: [
          { role: "system", content: systemPrompt },
          ...messages.slice(-8).map((m) => ({
            role: m.role === "assistant" ? "assistant" : "user",
            content: m.content.slice(0, 2000), // sanitize max length
          })),
        ],
        temperature: 0.2,
      };
      // Some free fallback models stall or reject strict response_format
      if (i === 0) {
        chatPayload.response_format = { type: "json_object" };
      }

      // 4. Execute server-side fetch with bounded timeout
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), attemptTimeoutMs);

        const response = await fetch(OPENROUTER_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "HTTP-Referer": process.env.NEXTAUTH_URL || "http://localhost:3000",
            "X-Title": "ProgressTracker AI Assistant",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(chatPayload),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          console.warn(`OpenRouter API error response (${currentModel}): HTTP ${response.status}`, errorText);

          if (response.status === 401) {
            throw new AppError("Invalid OpenRouter API Key. Please verify your server credentials.", 401);
          }

          // Any non-401 error (400, 402, 404, 429, 500+) -> fallback if available
          if (hasFallback) {
            console.warn(
              `Model ${currentModel} returned HTTP ${response.status}. Automatically falling back to candidate model: ${candidateModels[i + 1]}`
            );
            continue;
          }

          if (response.status === 402) {
            throw new AppError(
              "OpenRouter credit limit reached or insufficient credits. Please switch to a free model (e.g. openrouter/free) or recharge your balance.",
              402
            );
          } else if (response.status === 429) {
            throw new AppError("OpenRouter rate limit reached. Please wait a few moments and try again.", 429);
          } else if (response.status === 404) {
            throw new AppError(`The configured AI model "${currentModel}" is unavailable or retired on OpenRouter.`, 404);
          } else if (response.status >= 500) {
            throw new AppError("The AI provider is temporarily unavailable. Please try again shortly.", 503);
          } else {
            throw new AppError(`AI Assistant request failed (HTTP ${response.status}). Please try again.`, response.status);
          }
        }

        const responseJson = await response.json();

        // Handle error objects returned inside HTTP 200 by OpenRouter upstream providers
        if (responseJson?.error) {
          const errMsg = responseJson.error.message || "Upstream provider error";
          console.warn(`OpenRouter model ${currentModel} returned error object:`, errMsg);
          if (hasFallback) {
            console.warn(`Automatically falling back to candidate model: ${candidateModels[i + 1]}`);
            continue;
          }
          throw new AppError(`AI Assistant provider error: ${errMsg}`, responseJson.error.code || 502);
        }

        let rawContent = responseJson?.choices?.[0]?.message?.content;

        // In reasoning models or some providers, content might be empty while reasoning contains the reply
        if (!rawContent || (typeof rawContent === "string" && rawContent.trim() === "")) {
          const reasoning = responseJson?.choices?.[0]?.message?.reasoning;
          if (reasoning && typeof reasoning === "string" && reasoning.trim().length > 0) {
            rawContent = reasoning;
          }
        }

        if (!rawContent || (typeof rawContent === "string" && rawContent.trim() === "")) {
          console.warn(`Model ${currentModel} returned empty content.`);
          if (hasFallback) {
            console.warn(`Automatically falling back to candidate model: ${candidateModels[i + 1]}`);
            continue;
          }
          throw new AppError("Received empty response from AI model. Please try again.", 502);
        }

        // 5. Parse and validate structured output
        return this.parseStructuredAIResponse(rawContent);
      } catch (error: unknown) {
        lastError = error;
        if (error instanceof AppError && error.statusCode === 401) {
          throw error;
        }
        if (hasFallback) {
          console.warn(`Error invoking ${currentModel}, trying fallback model ${candidateModels[i + 1]}:`, error);
          continue;
        }
        if (error instanceof AppError) {
          throw error;
        }
        if (error instanceof Error && error.name === "AbortError") {
          throw new AppError("AI request timed out. Please try again with a shorter request.", 504);
        }
        console.error("aiService.chatWithAssistant error:", error);
        throw new AppError(
          error instanceof Error
            ? error.message
            : "Failed to communicate with AI Assistant. Please check network connection.",
          500
        );
      }
    }

    if (lastError instanceof AppError) {
      throw lastError;
    }
    throw new AppError("Failed to communicate with AI Assistant after trying all available models.", 500);
  },

  /**
   * Safely parses and normalizes the AI JSON response with multi-stage fallback and auto-repair tolerance.
   */
  parseStructuredAIResponse(rawText: string): AIResponseDTO {
    let cleanText = rawText.trim();

    // Strip markdown codeblocks if present (e.g. ```json ... ``` or ``` ... ```)
    const jsonBlockMatch = cleanText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonBlockMatch && jsonBlockMatch[1]) {
      cleanText = jsonBlockMatch[1].trim();
    } else if (cleanText.startsWith("```json")) {
      cleanText = cleanText.replace(/^```json\s*/, "").replace(/\s*```$/, "");
    } else if (cleanText.startsWith("```")) {
      cleanText = cleanText.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    // 1. Direct JSON parse attempt
    try {
      const parsed = JSON.parse(cleanText);
      if (parsed && typeof parsed === "object") {
        return this.normalizeParsedResponse(parsed as Record<string, unknown>, rawText);
      }
    } catch {
      // Continue to auto-repair
    }

    // Attempt parsing if there is an embedded JSON block inside curly braces
    const firstBrace = cleanText.indexOf("{");
    const lastBrace = cleanText.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const potentialJson = cleanText.slice(firstBrace, lastBrace + 1);
        const parsed = JSON.parse(potentialJson);
        if (parsed && typeof parsed === "object") {
          return this.normalizeParsedResponse(parsed as Record<string, unknown>, rawText);
        }
      } catch {
        // Continue to auto-repair
      }
    }

    // 2. Auto-repair for truncated JSON streams (e.g. missing closing quotes/brackets/braces)
    try {
      let repaired = cleanText.replace(/,\s*$/, "");
      const quoteCount = (repaired.match(/(?<!\\)"/g) || []).length;
      if (quoteCount % 2 !== 0) {
        repaired += '"';
      }
      const openBrackets = (repaired.match(/\[/g) || []).length;
      const closeBrackets = (repaired.match(/\]/g) || []).length;
      for (let i = 0; i < openBrackets - closeBrackets; i++) repaired += "]";

      const openBraces = (repaired.match(/\{/g) || []).length;
      const closeBraces = (repaired.match(/\}/g) || []).length;
      for (let i = 0; i < openBraces - closeBraces; i++) repaired += "}";

      const parsed = JSON.parse(repaired);
      if (parsed && typeof parsed === "object") {
        return this.normalizeParsedResponse(parsed as Record<string, unknown>, rawText);
      }
    } catch {
      // Continue to regex field extraction
    }

    // 3. Fallback regex field extraction
    const answerMatch = cleanText.match(/"answer"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const summaryMatch = cleanText.match(/"summary"\s*:\s*"((?:[^"\\]|\\.)*)"/);

    let extractedAnswer = "";
    if (answerMatch && answerMatch[1]) {
      try {
        extractedAnswer = JSON.parse(`"${answerMatch[1]}"`);
      } catch {
        extractedAnswer = answerMatch[1].replace(/\\n/g, "\n").replace(/\\"/g, '"');
      }
    }

    let extractedSummary = "";
    if (summaryMatch && summaryMatch[1]) {
      try {
        extractedSummary = JSON.parse(`"${summaryMatch[1]}"`);
      } catch {
        extractedSummary = summaryMatch[1].replace(/\\n/g, "\n").replace(/\\"/g, '"');
      }
    }

    if (extractedAnswer) {
      return {
        answer: extractedAnswer,
        summary: extractedSummary || extractedAnswer.slice(0, 140),
        priorities: [],
        insights: [],
        warnings: [],
        suggestedActions: [],
      };
    }

    // 4. Absolute fallback: never display raw JSON formatting to the user
    let fallbackText = rawText;
    if (fallbackText.startsWith("{") || fallbackText.includes('"answer":')) {
      fallbackText = fallbackText
        .replace(/^[{\s]*/, "")
        .replace(/"answer"\s*:\s*"/, "")
        .replace(/",\s*"summary"[\s\S]*$/, "")
        .replace(/\\n/g, "\n")
        .replace(/\\"/g, '"')
        .trim();
    }

    return {
      answer: fallbackText,
      summary: fallbackText.slice(0, 140),
      priorities: [],
      insights: [],
      warnings: [],
      suggestedActions: [],
    };
  },

  /**
   * Helper to normalize parsed structured AI responses and guarantee clean text.
   */
  normalizeParsedResponse(parsed: Record<string, unknown>, rawText: string): AIResponseDTO {
    let answer = typeof parsed.answer === "string" ? parsed.answer : rawText;
    let summary = typeof parsed.summary === "string" ? parsed.summary : "";

    // Clean nested JSON string if present
    if (answer.startsWith("{") && answer.includes('"answer"')) {
      try {
        const nested = JSON.parse(answer);
        if (nested.answer) answer = nested.answer;
        if (nested.summary && !summary) summary = nested.summary;
      } catch {
        // Keep answer
      }
    }

    if (!summary || summary.startsWith("{")) {
      summary = answer.slice(0, 140);
    }

    const rawPriorities = Array.isArray(parsed.priorities) ? parsed.priorities : [];
    const priorities: AIPriorityItem[] = rawPriorities
      .filter((p: unknown): p is Record<string, unknown> => p !== null && typeof p === "object")
      .map((p: Record<string, unknown>) => {
        const taskTitle =
          typeof p.taskTitle === "string"
            ? p.taskTitle
            : typeof p.task === "string"
            ? p.task
            : typeof p.title === "string"
            ? p.title
            : "Prioritized Action";

        const rawPrio = typeof p.priority === "string" ? p.priority.toLowerCase() : "medium";
        const priority: AIPriorityItem["priority"] = ["critical", "high", "medium", "low"].includes(rawPrio)
          ? (rawPrio as AIPriorityItem["priority"])
          : "medium";

        const reason =
          typeof p.reason === "string"
            ? p.reason
            : typeof p.description === "string"
            ? p.description
            : "Recommended by AI analysis";

        const estimatedMinutes =
          typeof p.estimatedMinutes === "number"
            ? p.estimatedMinutes
            : typeof p.minutes === "number"
            ? p.minutes
            : undefined;

        return {
          taskId: typeof p.taskId === "string" ? p.taskId : undefined,
          taskTitle,
          priority,
          reason,
          estimatedMinutes,
        };
      });

    const insights = Array.isArray(parsed.insights)
      ? (parsed.insights as unknown[]).filter((i: unknown): i is string => typeof i === "string")
      : [];
    const warnings = Array.isArray(parsed.warnings)
      ? (parsed.warnings as unknown[]).filter((w: unknown): w is string => typeof w === "string")
      : [];

    const rawActions = Array.isArray(parsed.suggestedActions) ? parsed.suggestedActions : [];
    const suggestedActions: string[] = rawActions
      .map((a: unknown) => {
        if (typeof a === "string") return a;
        if (a && typeof a === "object" && "action" in a && typeof (a as { action: unknown }).action === "string") {
          const actObj = a as { action: string; time?: string };
          return actObj.time ? `${actObj.action} (${actObj.time})` : actObj.action;
        }
        return null;
      })
      .filter((a: string | null): a is string => typeof a === "string" && a.length > 0);

    return {
      answer,
      summary,
      priorities,
      insights,
      warnings,
      suggestedActions,
    };
  },

  /**
   * Fast rule-based + factual snapshot insights for the dashboard banner.
   */
  async getQuickInsights(userId: string): Promise<AIQuickInsightsDTO> {
    const context = await this.buildUserProgressContext(userId);

    const hour = getHourInTimeZone(new Date());
    let greeting = "Good evening";
    if (hour < 12) greeting = "Good morning";
    else if (hour < 17) greeting = "Good afternoon";

    const highlights: string[] = [];

    // Overdue tasks highlight
    if (context.tasks.overdue.length > 0) {
      highlights.push(
        `⚠️ You have ${context.tasks.overdue.length} overdue ${
          context.tasks.overdue.length === 1 ? "task" : "tasks"
        } needing immediate attention.`
      );
    }

    // Streaks highlight
    const bestStreak = context.habits.reduce(
      (best, h) => (h.currentStreak > (best?.currentStreak || 0) ? h : best),
      null as (typeof context.habits)[0] | null
    );

    if (bestStreak && bestStreak.currentStreak > 0) {
      highlights.push(
        `🔥 "${bestStreak.title}" is on an active ${bestStreak.currentStreak}-day streak!`
      );
    }

    // Weekly completion highlight
    if (context.weeklyPerformance.totalTasksCompleted7Days > 0) {
      const tCount = context.weeklyPerformance.totalTasksCompleted7Days;
      const hCount = context.weeklyPerformance.totalHabitsCompleted7Days;
      highlights.push(
        `✅ You completed ${tCount} ${tCount === 1 ? "task" : "tasks"} and ${hCount} ${hCount === 1 ? "habit check-in" : "habit check-ins"} this week.`
      );
    }

    // Goals highlight
    const topGoal = context.goals.find((g) => g.status === "in_progress");
    if (topGoal) {
      highlights.push(
        `🎯 Goal "${topGoal.title}" is at ${topGoal.progressPercentage}% progress.`
      );
    }

    if (highlights.length === 0) {
      highlights.push(
        "🚀 Ready for a productive session! Create your first task or habit to track progress."
      );
    }

    let recommendation = "Review today's scheduled tasks and maintain your momentum.";
    if (context.tasks.overdue.length > 0) {
      recommendation = `Prioritize completing "${context.tasks.overdue[0].title}" first to clear your overdue backlog.`;
    } else if (context.tasks.dueToday.length > 0) {
      const dueCount = context.tasks.dueToday.length;
      recommendation = `Focus on completing your ${dueCount} ${dueCount === 1 ? "task" : "tasks"} due today.`;
    } else if (bestStreak && !bestStreak.isCompletedToday) {
      recommendation = `Complete "${bestStreak.title}" today to keep your ${bestStreak.currentStreak}-day streak alive.`;
    }

    return {
      greeting,
      highlights,
      urgentTasksCount: context.tasks.overdue.length + context.tasks.dueToday.length,
      overdueTasksCount: context.tasks.overdue.length,
      bestStreakHabit: bestStreak ? bestStreak.title : null,
      bestStreakDays: bestStreak ? bestStreak.currentStreak : 0,
      dailyRate: context.userSummary.dailyCompletionRate,
      weeklyTasksDone: context.weeklyPerformance.totalTasksCompleted7Days,
      recommendation,
    };
  },
};
