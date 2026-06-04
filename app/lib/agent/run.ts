// The triage agent loop. Given a support ticket, the model autonomously calls tools
// (classify, then search the KB one or more times) and finally drafts a grounded reply.
// We record every model turn and tool execution as a trace so the UI can show *how* the
// agent reached its answer — the part that makes an agent legible rather than magic.
import type { Classification, SearchHit } from "../mlClient";
import { getProvider, type Msg, type ProviderName, type ToolCall } from "../providers";
import { executeTool, TOOLS } from "./tools";

export interface TraceStep {
  kind: "model" | "tool";
  // model step:
  text?: string;
  toolCalls?: ToolCall[];
  latencyMs?: number;
  costUsd?: number;
  usage?: { inputTokens: number; outputTokens: number };
  // tool step:
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolOutput?: unknown;
}

export interface AgentResult {
  ticket: string;
  classification: Classification | null;
  citations: SearchHit[];
  finalReply: string;
  trace: TraceStep[];
  totals: { steps: number; latencyMs: number; costUsd: number; inputTokens: number; outputTokens: number };
  provider: string;
  model: string;
  stoppedReason: "completed" | "max_steps";
}

// Robustness layer: smaller local models often make the first tool call natively, then emit
// later calls as raw JSON in their text instead of as structured tool calls. This recovers
// those: it scans the text for balanced {...} blocks that parse to a known tool invocation,
// returning them as ToolCalls plus the text with those blocks stripped out. Frontier models
// rarely need this; it's what makes the local-model path actually work.
export function parseTextToolCalls(text: string, known: string[]): { calls: ToolCall[]; cleaned: string } {
  const stripped = text.replace(/```(?:json)?/gi, "");
  const spans: [number, number][] = [];
  for (let i = 0; i < stripped.length; i++) {
    if (stripped[i] !== "{") continue;
    let depth = 0;
    for (let j = i; j < stripped.length; j++) {
      if (stripped[j] === "{") depth++;
      else if (stripped[j] === "}" && --depth === 0) {
        spans.push([i, j + 1]);
        i = j;
        break;
      }
    }
  }
  const calls: ToolCall[] = [];
  let cleaned = stripped;
  for (const [a, b] of spans) {
    const sub = stripped.slice(a, b);
    try {
      const obj = JSON.parse(sub);
      const name = obj.name ?? obj.tool ?? obj.function?.name;
      const args = obj.parameters ?? obj.arguments ?? obj.input ?? obj.function?.arguments ?? {};
      if (typeof name === "string" && known.includes(name)) {
        calls.push({ id: `text_${calls.length}`, name, input: typeof args === "object" ? args : {} });
        cleaned = cleaned.replace(sub, "");
      }
    } catch {
      /* not JSON — ignore */
    }
  }
  return { calls, cleaned: cleaned.trim() };
}

const SYSTEM = `You are DocIntel's support triage agent. For each incoming ticket you must:
1. Call classify_ticket once on the ticket to determine its routing category.
2. Call search_kb one or more times to gather the facts needed to answer. Use specific queries.
3. Draft a concise, friendly reply to the customer that is GROUNDED ONLY in the knowledge-base
   excerpts you retrieved. Cite the article IDs you used inline, e.g. (KB-003). If the
   knowledge base does not cover the issue, say you'll escalate to a human specialist instead
   of guessing.

Always use the tools before writing the reply. When you have enough information, respond with
the final customer reply as plain text and do not call any more tools.`;

export async function runAgent(
  ticket: string,
  opts: { provider?: ProviderName; maxSteps?: number } = {},
): Promise<AgentResult> {
  const provider = getProvider(opts.provider);
  const maxSteps = opts.maxSteps ?? 6;

  const messages: Msg[] = [
    { role: "user", content: `Incoming support ticket:\n"""\n${ticket}\n"""` },
  ];

  const trace: TraceStep[] = [];
  let classification: Classification | null = null;
  const citations: SearchHit[] = [];
  const totals = { steps: 0, latencyMs: 0, costUsd: 0, inputTokens: 0, outputTokens: 0 };
  let finalReply = "";
  let stoppedReason: AgentResult["stoppedReason"] = "max_steps";

  for (let step = 0; step < maxSteps; step++) {
    const res = await provider.complete({
      system: SYSTEM,
      messages,
      tools: TOOLS,
      maxTokens: 800,
      temperature: 0.2,
    });
    totals.steps++;
    totals.latencyMs += res.latencyMs;
    totals.costUsd += res.costUsd;
    totals.inputTokens += res.usage.inputTokens;
    totals.outputTokens += res.usage.outputTokens;

    // Use native tool calls if present; otherwise try to recover text-emitted ones.
    let toolCalls = res.toolCalls;
    let text = res.text;
    if (toolCalls.length === 0) {
      const recovered = parseTextToolCalls(res.text, TOOLS.map((t) => t.name));
      if (recovered.calls.length) {
        toolCalls = recovered.calls;
        text = recovered.cleaned;
      }
    }

    trace.push({
      kind: "model",
      text,
      toolCalls,
      latencyMs: res.latencyMs,
      costUsd: res.costUsd,
      usage: res.usage,
    });

    if (toolCalls.length === 0) {
      finalReply = res.text.trim();
      stoppedReason = "completed";
      break;
    }

    // Record the assistant's tool-call turn, then execute each call and feed results back.
    messages.push({ role: "assistant", content: text, toolCalls });
    for (const call of toolCalls) {
      const out = await executeTool(call.name, call.input);
      trace.push({ kind: "tool", toolName: call.name, toolInput: call.input, toolOutput: out.data });
      if (call.name === "classify_ticket" && out.data) classification = out.data as Classification;
      if (call.name === "search_kb" && Array.isArray(out.data)) {
        for (const h of out.data as SearchHit[]) {
          if (!citations.some((c) => c.id === h.id)) citations.push(h);
        }
      }
      messages.push({ role: "tool", toolCallId: call.id, name: call.name, content: out.content });
    }
  }

  // Fallback: if the model hit the step cap mid-loop, surface the last text it produced.
  if (!finalReply) {
    const lastModel = [...trace].reverse().find((t) => t.kind === "model" && t.text);
    finalReply = lastModel?.text?.trim() || "(agent did not produce a final reply)";
  }

  return {
    ticket,
    classification,
    citations,
    finalReply,
    trace,
    totals,
    provider: provider.name,
    model: provider.model,
    stoppedReason,
  };
}
