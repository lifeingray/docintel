import { describe, expect, it } from "vitest";

import { toAnthropicMessages } from "../lib/providers/anthropic";
import { toOllamaMessages } from "../lib/providers/ollama";
import type { Msg } from "../lib/providers/types";

// A representative agent conversation: user asks, assistant calls two tools, both results come
// back, assistant answers. The two serializers must each map this to their provider's format.
const convo: Msg[] = [
  { role: "user", content: "ticket text" },
  {
    role: "assistant",
    content: "let me check",
    toolCalls: [
      { id: "t1", name: "classify_ticket", input: { text: "x" } },
      { id: "t2", name: "search_kb", input: { query: "refund" } },
    ],
  },
  { role: "tool", toolCallId: "t1", name: "classify_ticket", content: "REFUND" },
  { role: "tool", toolCallId: "t2", name: "search_kb", content: "[1] ..." },
  { role: "assistant", content: "final reply", toolCalls: [] },
];

describe("toOllamaMessages", () => {
  it("maps user/assistant(tool_calls)/tool roles", () => {
    const out = toOllamaMessages(convo) as Record<string, any>[];
    expect(out[0]).toEqual({ role: "user", content: "ticket text" });
    expect(out[1].role).toBe("assistant");
    expect(out[1].tool_calls).toHaveLength(2);
    expect(out[1].tool_calls[0]).toEqual({ function: { name: "classify_ticket", arguments: { text: "x" } } });
    expect(out[2]).toEqual({ role: "tool", content: "REFUND", tool_name: "classify_ticket" });
  });

  it("omits tool_calls when an assistant turn has none", () => {
    const out = toOllamaMessages([{ role: "assistant", content: "hi", toolCalls: [] }]) as Record<string, any>[];
    expect(out[0].tool_calls).toBeUndefined();
  });
});

describe("toAnthropicMessages", () => {
  it("emits tool_use blocks and groups tool results into one user turn", () => {
    const out = toAnthropicMessages(convo) as any[];
    // user, assistant(text+2 tool_use), user(2 tool_result), assistant(text)
    expect(out).toHaveLength(4);
    expect(out[0]).toEqual({ role: "user", content: "ticket text" });

    const asst = out[1];
    expect(asst.role).toBe("assistant");
    expect(asst.content[0]).toEqual({ type: "text", text: "let me check" });
    const toolUses = asst.content.filter((b: any) => b.type === "tool_use");
    expect(toolUses.map((b: any) => b.id)).toEqual(["t1", "t2"]);

    const results = out[2];
    expect(results.role).toBe("user");
    expect(results.content).toHaveLength(2);
    expect(results.content[0]).toEqual({ type: "tool_result", tool_use_id: "t1", content: "REFUND" });

    expect(out[3].role).toBe("assistant");
  });

  it("passes a plain user turn through as text", () => {
    const out = toAnthropicMessages([{ role: "user", content: "hi" }]) as any[];
    expect(out[0]).toEqual({ role: "user", content: "hi" });
  });
});
