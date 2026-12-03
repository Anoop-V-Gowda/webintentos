import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { ALLOWED_ACTIONS, type IntentPlanResponse, type UserSession } from "@/lib/types";
import { validateAndNormalizeSteps } from "@/lib/workflowValidator";
import {
  extractAmountFilter,
  extractSearchHint,
  runFallbackPlanner,
} from "@/lib/fallbackPlanner";
import { getServerSession } from "@/lib/session";

/**
 * Server-side intent planning endpoint (`POST /api/intent`).
 * - Requires an authenticated demo session cookie.
 * - Reads GEMINI_API_KEY and GEMINI_MODEL strictly from .env.local.
 * - Enforces a per-session limit of 20 AI calls.
 * - Retries up to 2 times with short backoff on Gemini 503 / 429 errors.
 * - Never exposes raw API error JSON; returns friendly fallback messages.
 */

const AI_CALL_LIMIT = 20;
const RETRY_DELAYS_MS = [1000, 1800];

const sessionCallCounts = new Map<string, number>();

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    kind: {
      type: Type.STRING,
      enum: ["workflow", "clarify"],
      description:
        "Use 'workflow' when intent maps clearly to actions; use 'clarify' when the intent is vague or ambiguous.",
    },
    summary: {
      type: Type.STRING,
      description: "Friendly, plain-English 1-sentence summary for end users.",
    },
    question: {
      type: Type.STRING,
      description: "Simple clarifying question when kind is 'clarify'.",
    },
    options: {
      type: Type.ARRAY,
      description: "3-4 concrete tappable intent options when kind is 'clarify'.",
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          intent: { type: Type.STRING },
        },
        required: ["label", "intent"],
      },
    },
    steps: {
      type: Type.ARRAY,
      description: "Ordered list of workflow steps using ONLY whitelisted actions.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          action: {
            type: Type.STRING,
            enum: [...ALLOWED_ACTIONS],
          },
          label: {
            type: Type.STRING,
            description:
              "Short plain-English sentence without step numbers or action codes, e.g. 'Open the dashboard', 'Show failed payments from yesterday', 'Open payment T002'.",
          },
          description: {
            type: Type.STRING,
            description: "Technical explanation of the step for the 'How it works' inspector.",
          },
          params: {
            type: Type.OBJECT,
            properties: {
              page: { type: Type.STRING, enum: ["dashboard", "reports"] },
              status: { type: Type.STRING, enum: ["all", "success", "failed", "pending"] },
              date: {
                type: Type.STRING,
                description: "'all', 'today', 'yesterday', or YYYY-MM-DD",
              },
              search: { type: Type.STRING },
              amount: {
                type: Type.OBJECT,
                description:
                  "Optional numeric amount condition for filter, e.g. below 2000 -> { operator: 'lt', value: 2000 }.",
                properties: {
                  operator: {
                    type: Type.STRING,
                    enum: ["lt", "gt", "lte", "gte"],
                  },
                  value: { type: Type.NUMBER },
                },
                required: ["operator", "value"],
              },
              transactionId: {
                type: Type.STRING,
                description: "Transaction ID like T002 for open_record",
              },
              format: { type: Type.STRING, enum: ["csv"] },
              metric: {
                type: Type.STRING,
                enum: ["top_failed", "status_breakdown", "daily_overview", "custom"],
              },
              limit: { type: Type.INTEGER },
              statusFilter: { type: Type.STRING, enum: ["all", "success", "failed", "pending"] },
              title: { type: Type.STRING },
            },
          },
        },
        required: ["id", "action", "label", "description", "params"],
      },
    },
  },
  required: ["kind", "summary"],
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableGeminiError(err: unknown): boolean {
  const message =
    err instanceof Error ? err.message : typeof err === "string" ? err : JSON.stringify(err ?? "");
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : undefined;

  if (status === 429 || status === 503) return true;
  return /\b(429|503)\b|resource_exhausted|unavailable|overloaded|rate.?limit|quota|too many requests|service unavailable/i.test(
    message
  );
}

function buildSystemPrompt(
  todayDate: string,
  yesterdayDate: string,
  session: UserSession
): string {
  const scopeNote =
    session.role === "viewer"
      ? `The signed-in user is ${session.userName} (Viewer role). Her workspace is scoped ONLY to her own transactions, and she does NOT have export permission. Still include the 'export' step if she asks to export so the runtime permission guard can explain it clearly.`
      : `The signed-in user is ${session.userName} (Admin role). She can view all 30 transactions and export CSV files.`;

  return `You are the WebIntentOS workflow planner for a payment operations app.
${scopeNote}

Convert the user's plain-English goal into a workflow using ONLY this strict action WHITELIST:
1. "navigate" — params: { page: "dashboard" | "reports" }
2. "filter" — params: { status: "all" | "success" | "failed" | "pending", date: "all" | "today" | "yesterday" | "YYYY-MM-DD", search: string, amount?: { operator: "lt" | "gt" | "lte" | "gte", value: number } }
3. "open_record" — params: { transactionId: string (e.g., "T002") }
4. "export" — params: { format: "csv" }
5. "summarize" — params: { metric: "top_failed" | "status_breakdown" | "daily_overview" | "custom", limit: number, statusFilter: "all" | "success" | "failed" | "pending", title: string }

PLAIN-ENGLISH LABEL RULES:
- For every step's "label", write a clean, friendly sentence WITHOUT step numbers or technical action codes (e.g., "Open the dashboard", "Show failed payments under $2,000", "Open payment T002", "Export matching payments to CSV", "Compare the 3 biggest failed payments").
- Today's date is ${todayDate}. Yesterday's date is ${yesterdayDate}.
- For amount phrases in filter intents (e.g. "below 2000", "under 2000", "less than 2000" -> { operator: "lt", value: 2000 }; "above 2000", "over 2000", "more than 2000" -> { operator: "gt", value: 2000 }; "at most 2000" -> "lte"; "at least 2000" -> "gte"), ALWAYS populate params.amount alongside status/date. Example filter step: { "id": "step-2", "action": "filter", "label": "Show failed payments under $2,000", "description": "Filter status=failed and amount lt 2000.", "params": { "status": "failed", "date": "all", "search": "", "amount": { "operator": "lt", "value": 2000 } } }.
- For dashboard filtering intents (e.g. "Show failed payments below 2000"), start with navigate (page: "dashboard") followed by filter with status/date/amount so the view scrolls to the results.
- When inspecting a specific transaction ID (e.g. "Find why payment T002 failed"), navigate to "dashboard", filter with search: "T002", and call "open_record" with transactionId: "T002".
- When filtering and exporting (e.g. "Show failed payments from yesterday and export them"), navigate to "dashboard", filter with status/date, then call "export".
- When comparing/summarizing (e.g. "Compare my three biggest failed payments"), navigate to "reports" and call "summarize" with metric: "top_failed", limit: 3, statusFilter: "failed". Note: summarization will run only on the transactions the current user is allowed to see.
- When the intent is vague or underspecified (e.g. "fix the thing", "help", "check it", "do something"), return kind: "clarify" with a short friendly question and 4 specific tappable options.`;
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in first to run workflows." },
      { status: 401 }
    );
  }

  let body: {
    intent?: unknown;
    sessionId?: unknown;
    todayDate?: unknown;
    yesterdayDate?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const intent = typeof body.intent === "string" ? body.intent.trim() : "";
  if (!intent) {
    return NextResponse.json({ error: "Please enter what you would like to do." }, { status: 400 });
  }

  const sessionId =
    typeof body.sessionId === "string" && body.sessionId.trim()
      ? `${session.userName}-${body.sessionId.trim()}`
      : `${session.userName}-default`;

  const now = new Date();
  const todayFallback = now.toISOString().slice(0, 10);
  const yesterdayFallback = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);

  const todayDate =
    typeof body.todayDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.todayDate)
      ? body.todayDate
      : todayFallback;
  const yesterdayDate =
    typeof body.yesterdayDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.yesterdayDate)
      ? body.yesterdayDate
      : yesterdayFallback;

  const currentCalls = sessionCallCounts.get(sessionId) ?? 0;

  if (currentCalls >= AI_CALL_LIMIT) {
    const fallback = runFallbackPlanner(
      intent,
      "Session AI limit reached, using basic mode.",
      currentCalls,
      AI_CALL_LIMIT,
      session
    );
    return NextResponse.json(fallback);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    const fallback = runFallbackPlanner(
      intent,
      "AI key is not configured, using basic mode.",
      currentCalls,
      AI_CALL_LIMIT,
      session
    );
    return NextResponse.json(fallback);
  }

  // Count as 1 AI request for this session even if internal 503/429 retries occur
  const nextCalls = currentCalls + 1;
  sessionCallCounts.set(sessionId, nextCalls);

  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: `User intent: "${intent}"`,
        config: {
          systemInstruction: buildSystemPrompt(todayDate, yesterdayDate, session),
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.1,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new Error("Empty response from Gemini");
      }

      const parsed = JSON.parse(rawText) as {
        kind?: string;
        summary?: string;
        question?: string;
        options?: Array<{ label?: string; intent?: string }>;
        steps?: unknown[];
      };

      if (parsed.kind === "clarify") {
        const options = Array.isArray(parsed.options)
          ? parsed.options
              .filter(
                (opt): opt is { label: string; intent: string } =>
                  typeof opt?.label === "string" &&
                  opt.label.trim().length > 0 &&
                  typeof opt?.intent === "string" &&
                  opt.intent.trim().length > 0
              )
              .slice(0, 4)
          : [];

        const clarifyResponse: IntentPlanResponse = {
          kind: "clarify",
          intent,
          summary: parsed.summary || "I need a bit more detail before continuing.",
          question:
            parsed.question ||
            `Could you clarify what you would like to do with "${intent}"?`,
          options:
            options.length > 0
              ? options
              : runFallbackPlanner(intent, "", nextCalls, AI_CALL_LIMIT, session)
                  .options,
          mode: "gemini",
          aiCallsUsed: nextCalls,
          aiCallsLimit: AI_CALL_LIMIT,
        };
        return NextResponse.json(clarifyResponse);
      }

      const validatedSteps = validateAndNormalizeSteps(parsed.steps).map(
        (step) => {
          if (step.action !== "filter") return step;
          const nextParams = { ...step.params };
          if (!nextParams.amount) {
            const inferredAmount =
              extractAmountFilter(step.description) ??
              extractAmountFilter(step.label) ??
              extractAmountFilter(intent);
            if (inferredAmount) {
              nextParams.amount = inferredAmount;
            }
          }
          if (!nextParams.search) {
            const inferredSearch =
              extractSearchHint(step.description) ||
              extractSearchHint(step.label) ||
              extractSearchHint(intent);
            if (inferredSearch) {
              nextParams.search = inferredSearch;
            }
          }
          return { ...step, params: nextParams };
        }
      );

      const workflowResponse: IntentPlanResponse = {
        kind: "workflow",
        intent,
        summary: parsed.summary || "Here is the plan for your request.",
        steps: validatedSteps,
        mode: "gemini",
        aiCallsUsed: nextCalls,
        aiCallsLimit: AI_CALL_LIMIT,
      };

      return NextResponse.json(workflowResponse);
    } catch (err: unknown) {
      lastError = err;
      const shouldRetry =
        attempt < RETRY_DELAYS_MS.length && isRetryableGeminiError(err);
      if (shouldRetry) {
        await sleep(RETRY_DELAYS_MS[attempt]);
        continue;
      }
      break;
    }
  }

  // Friendly fallback message — never expose raw Gemini error JSON to the UI
  const friendlyReason = isRetryableGeminiError(lastError)
    ? "AI is busy right now, using basic mode."
    : "AI is temporarily unavailable, using basic mode.";

  const fallback = runFallbackPlanner(
    intent,
    friendlyReason,
    nextCalls,
    AI_CALL_LIMIT,
    session
  );
  return NextResponse.json(fallback);
}
