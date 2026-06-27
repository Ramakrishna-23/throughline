import Anthropic from "@anthropic-ai/sdk";

export interface ExtractedItem {
  title: string;
  owner: string | null;
  priority: "high" | "medium" | "low";
  acceptance: string | null;
  service: string;
}

export interface ExtractionResult {
  summary: string;
  decisions: string[];
  items: ExtractedItem[];
}

export class AnthropicNotConfiguredError extends Error {
  constructor() {
    super(
      "Anthropic AI integration is not configured yet. Complete the AI integration setup to enable transcript extraction.",
    );
    this.name = "AnthropicNotConfiguredError";
  }
}

function getClient(): Anthropic {
  const baseURL = process.env["AI_INTEGRATIONS_ANTHROPIC_BASE_URL"];
  const apiKey = process.env["AI_INTEGRATIONS_ANTHROPIC_API_KEY"];
  if (!baseURL || !apiKey) {
    throw new AnthropicNotConfiguredError();
  }
  return new Anthropic({ apiKey, baseURL });
}

const SYSTEM_PROMPT = `You are an operations analyst that turns raw meeting transcripts into structured, accountable work.

Given a transcript, return STRICT JSON (no markdown fences, no prose) with this exact shape:
{
  "summary": string,            // 1-3 sentence neutral summary of the meeting
  "decisions": string[],        // key decisions made, each a short sentence; [] if none
  "items": [                    // concrete action items extracted from the meeting
    {
      "title": string,          // imperative, specific, <= 120 chars
      "owner": string | null,   // the person responsible (first name is fine), or null if unassigned
      "priority": "high" | "medium" | "low",
      "acceptance": string | null, // a short, testable definition of done, or null
      "service": string         // a short area/domain tag (e.g. "frontend", "billing", "ops", "general")
    }
  ]
}

Rules:
- Only extract real action items that imply someone needs to do something. Do not invent work.
- If the transcript is empty or has no action items, return items: [].
- Keep titles crisp and outcome-oriented. Never include speaker labels in titles.
- Always return valid JSON parseable by JSON.parse.`;

function coercePriority(value: unknown): "high" | "medium" | "low" {
  if (value === "high" || value === "medium" || value === "low") return value;
  return "medium";
}

function coerceString(value: unknown): string | null {
  if (typeof value === "string" && value.trim().length > 0) return value.trim();
  return null;
}

export async function extractFromTranscript(
  transcript: string,
): Promise<ExtractionResult> {
  const client = getClient();

  const message = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `Transcript:\n\n${transcript}`,
      },
    ],
  });

  const block = message.content[0];
  const raw = block && block.type === "text" ? block.text : "";

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJson(raw));
  } catch {
    throw new Error("Failed to parse extraction output from the model.");
  }

  const obj = (parsed ?? {}) as Record<string, unknown>;
  const summary = coerceString(obj["summary"]) ?? "Meeting processed.";
  const decisions = Array.isArray(obj["decisions"])
    ? (obj["decisions"] as unknown[])
        .map((d) => coerceString(d))
        .filter((d): d is string => d !== null)
    : [];
  const rawItems = Array.isArray(obj["items"]) ? (obj["items"] as unknown[]) : [];

  const items: ExtractedItem[] = rawItems
    .map((it) => {
      const record = (it ?? {}) as Record<string, unknown>;
      const title = coerceString(record["title"]);
      if (!title) return null;
      return {
        title,
        owner: coerceString(record["owner"]),
        priority: coercePriority(record["priority"]),
        acceptance: coerceString(record["acceptance"]),
        service: coerceString(record["service"]) ?? "general",
      } satisfies ExtractedItem;
    })
    .filter((it): it is ExtractedItem => it !== null);

  return { summary, decisions, items };
}

function extractJson(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}
