// Frontier provider: Anthropic Claude API. Computes USD cost per call so the eval layer can
// report a real local-vs-frontier comparison. Uses prompt caching on the system prompt —
// the system+tools block is identical across calls, so caching it cuts cost and latency.
import Anthropic from "@anthropic-ai/sdk";

import { env } from "../env";
import type { CompleteOptions, CompletionResult, Msg, Provider, ToolCall } from "./types";

// Serialize our provider-agnostic Msg union into Anthropic's format: assistant tool calls
// become `tool_use` blocks; consecutive tool results are grouped into one user turn of
// `tool_result` blocks (Anthropic requires every tool_use be answered in the next user turn).
export function toAnthropicMessages(msgs: Msg[]): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  let pending: Anthropic.ToolResultBlockParam[] = [];
  const flush = () => {
    if (pending.length) {
      out.push({ role: "user", content: pending });
      pending = [];
    }
  };
  for (const m of msgs) {
    if (m.role === "tool") {
      pending.push({ type: "tool_result", tool_use_id: m.toolCallId, content: m.content });
      continue;
    }
    flush();
    if (m.role === "user") {
      out.push({ role: "user", content: m.content });
    } else {
      const blocks: Anthropic.ContentBlockParam[] = [];
      if (m.content) blocks.push({ type: "text", text: m.content });
      for (const tc of m.toolCalls ?? []) {
        blocks.push({ type: "tool_use", id: tc.id, name: tc.name, input: tc.input });
      }
      out.push({ role: "assistant", content: blocks.length ? blocks : m.content });
    }
  }
  flush();
  return out;
}

// USD per 1M tokens. Approximate published list prices — verify against current pricing;
// they only affect the cost *estimate*, not behavior. cacheWrite ≈ 1.25× in, cacheRead ≈ 0.1× in.
const PRICES: Record<string, { in: number; out: number }> = {
  "claude-opus-4": { in: 15, out: 75 },
  "claude-sonnet-4": { in: 3, out: 15 },
  "claude-haiku-4": { in: 1, out: 5 },
};

function priceFor(model: string) {
  const key = Object.keys(PRICES).find((k) => model.startsWith(k));
  return key ? PRICES[key] : { in: 3, out: 15 };
}

export class AnthropicProvider implements Provider {
  readonly name = "anthropic";
  private client: Anthropic;
  constructor(readonly model: string = env.anthropicModel) {
    if (!env.anthropicKey) throw new Error("ANTHROPIC_API_KEY is not set (see .env).");
    this.client = new Anthropic({ apiKey: env.anthropicKey });
  }

  async complete(opts: CompleteOptions): Promise<CompletionResult> {
    const started = Date.now();
    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: opts.maxTokens ?? 1024,
      temperature: opts.temperature ?? 0.2,
      ...(opts.system
        ? { system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }] }
        : {}),
      messages: toAnthropicMessages(opts.messages),
      ...(opts.tools?.length
        ? {
            tools: opts.tools.map((t) => ({
              name: t.name,
              description: t.description,
              input_schema: t.input_schema as Anthropic.Tool.InputSchema,
            })),
          }
        : {}),
    });
    const latencyMs = Date.now() - started;

    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const toolCalls: ToolCall[] = res.content
      .filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use")
      .map((b) => ({ id: b.id, name: b.name, input: b.input as Record<string, unknown> }));

    const p = priceFor(this.model);
    const u = res.usage;
    const cacheRead = u.cache_read_input_tokens ?? 0;
    const cacheWrite = u.cache_creation_input_tokens ?? 0;
    const costUsd =
      (u.input_tokens * p.in +
        cacheRead * p.in * 0.1 +
        cacheWrite * p.in * 1.25 +
        u.output_tokens * p.out) /
      1_000_000;

    return {
      text,
      toolCalls,
      stopReason: res.stop_reason ?? "stop",
      usage: { inputTokens: u.input_tokens + cacheRead + cacheWrite, outputTokens: u.output_tokens },
      costUsd,
      latencyMs,
      provider: this.name,
      model: this.model,
    };
  }
}
