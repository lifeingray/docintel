// One interface, swappable backends. The agent and RAG layers only ever see `Provider`,
// so switching between local Ollama and the Claude API is a config change (LLM_PROVIDER).

// A tool the model may call. input_schema is JSON Schema.
export interface ToolDef {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

// Provider-agnostic conversation turns. The richer shape (assistant tool calls + tool
// results) is what makes a multi-step agent loop work; each provider serializes these into
// its own native tool-use format. A plain {role:"user", content} still works for simple RAG.
export type Msg =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool"; toolCallId: string; name: string; content: string };

export interface CompleteOptions {
  system?: string;
  messages: Msg[];
  tools?: ToolDef[];
  maxTokens?: number;
  temperature?: number;
}

export interface CompletionResult {
  text: string;
  toolCalls: ToolCall[];
  stopReason: string;
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number; // 0 for local providers
  latencyMs: number;
  provider: string;
  model: string;
}

export interface Provider {
  readonly name: string;
  readonly model: string;
  complete(opts: CompleteOptions): Promise<CompletionResult>;
}
