// Local provider: Ollama's /api/chat. Free (costUsd = 0). llama3.1 supports tool-calling,
// which the agent relies on. Token counts come back as prompt_eval_count / eval_count.
import { env } from "../env";
import type { CompleteOptions, CompletionResult, Msg, Provider, ToolCall } from "./types";

interface OllamaToolCall {
  function: { name: string; arguments: Record<string, unknown> };
}

// Serialize our provider-agnostic Msg union into Ollama's chat format: assistant turns carry
// `tool_calls`; tool results are role:"tool" messages. Exported so it can be unit-tested.
export function toOllamaMessages(msgs: Msg[]): Record<string, unknown>[] {
  return msgs.map((m) => {
    if (m.role === "assistant") {
      return {
        role: "assistant",
        content: m.content,
        ...(m.toolCalls?.length
          ? { tool_calls: m.toolCalls.map((tc) => ({ function: { name: tc.name, arguments: tc.input } })) }
          : {}),
      };
    }
    if (m.role === "tool") {
      return { role: "tool", content: m.content, tool_name: m.name };
    }
    return { role: "user", content: m.content };
  });
}

interface OllamaResponse {
  message: { content: string; tool_calls?: OllamaToolCall[] };
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
}

export class OllamaProvider implements Provider {
  readonly name = "ollama";
  constructor(readonly model: string = env.ollamaModel) {}

  async complete(opts: CompleteOptions): Promise<CompletionResult> {
    const messages = [
      ...(opts.system ? [{ role: "system", content: opts.system }] : []),
      ...toOllamaMessages(opts.messages),
    ];
    const body: Record<string, unknown> = {
      model: this.model,
      messages,
      stream: false,
      options: { temperature: opts.temperature ?? 0.2, num_predict: opts.maxTokens ?? 1024 },
    };
    if (opts.tools?.length) {
      body.tools = opts.tools.map((t) => ({
        type: "function",
        function: { name: t.name, description: t.description, parameters: t.input_schema },
      }));
    }

    const started = Date.now();
    const res = await fetch(`${env.ollamaHost}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as OllamaResponse;
    const latencyMs = Date.now() - started;

    const toolCalls: ToolCall[] = (data.message.tool_calls ?? []).map((tc, i) => ({
      id: `call_${i}`,
      name: tc.function.name,
      input: tc.function.arguments ?? {},
    }));

    return {
      text: data.message.content ?? "",
      toolCalls,
      stopReason: toolCalls.length ? "tool_use" : data.done_reason ?? "stop",
      usage: {
        inputTokens: data.prompt_eval_count ?? 0,
        outputTokens: data.eval_count ?? 0,
      },
      costUsd: 0,
      latencyMs,
      provider: this.name,
      model: this.model,
    };
  }
}
