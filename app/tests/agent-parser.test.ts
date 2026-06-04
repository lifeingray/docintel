import { describe, expect, it } from "vitest";

import { parseTextToolCalls } from "../lib/agent/run";

const KNOWN = ["classify_ticket", "search_kb"];

describe("parseTextToolCalls (recovers text-emitted tool calls from small models)", () => {
  it("extracts a JSON tool call using the 'parameters' key", () => {
    const text = 'Let me look that up. {"name": "search_kb", "parameters": {"query": "refund policy"}}';
    const { calls, cleaned } = parseTextToolCalls(text, KNOWN);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe("search_kb");
    expect(calls[0].input).toEqual({ query: "refund policy" });
    expect(cleaned).toBe("Let me look that up.");
  });

  it("also accepts the 'arguments' key and nested objects", () => {
    const text = '{"name":"search_kb","arguments":{"query":"x","k":3}}';
    const { calls } = parseTextToolCalls(text, KNOWN);
    expect(calls[0].input).toEqual({ query: "x", k: 3 });
  });

  it("strips ```json fences", () => {
    const text = '```json\n{"name":"classify_ticket","parameters":{"text":"hi"}}\n```';
    const { calls } = parseTextToolCalls(text, KNOWN);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe("classify_ticket");
  });

  it("returns no calls for plain prose", () => {
    const { calls, cleaned } = parseTextToolCalls("Here is your answer, thanks!", KNOWN);
    expect(calls).toHaveLength(0);
    expect(cleaned).toBe("Here is your answer, thanks!");
  });

  it("ignores JSON objects that aren't known tools", () => {
    const { calls } = parseTextToolCalls('{"name":"not_a_tool","parameters":{}}', KNOWN);
    expect(calls).toHaveLength(0);
  });
});
