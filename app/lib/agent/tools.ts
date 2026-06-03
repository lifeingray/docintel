// The tools the triage agent can call. Each has a JSON-Schema definition (sent to the model)
// and an executor (run when the model calls it). Executors return BOTH a `content` string
// (fed back to the model) and structured `data` (rendered in the trace UI).
import { classify, search, type Classification, type SearchHit } from "../mlClient";
import type { ToolDef } from "../providers";

export const TOOLS: ToolDef[] = [
  {
    name: "classify_ticket",
    description:
      "Classify a support ticket into a routing category (e.g. Billing, Account & Login, " +
      "Orders, Developer, Security, Technical). Call this once, first, on the ticket text.",
    input_schema: {
      type: "object",
      properties: { text: { type: "string", description: "The ticket text to classify." } },
      required: ["text"],
    },
  },
  {
    name: "search_kb",
    description:
      "Search the support knowledge base for passages relevant to a query. Returns numbered " +
      "excerpts with their article IDs. Call this to gather facts before drafting a reply. " +
      "You may call it more than once with different queries.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look up in the knowledge base." },
        k: { type: "integer", description: "How many excerpts to return (default 4).", default: 4 },
      },
      required: ["query"],
    },
  },
];

export interface ToolOutput {
  content: string; // what the model sees
  data: unknown; // what the trace UI renders
}

export async function executeTool(name: string, input: Record<string, unknown>): Promise<ToolOutput> {
  switch (name) {
    case "classify_ticket": {
      const cls: Classification = await classify(String(input.text ?? ""));
      return {
        content: `category=${cls.label} confidence=${cls.confidence} source=${cls.source}`,
        data: cls,
      };
    }
    case "search_kb": {
      const k = typeof input.k === "number" ? input.k : 4;
      const hits: SearchHit[] = await search(String(input.query ?? ""), k);
      const content = hits.length
        ? hits
            .map((h, i) => `[${i + 1}] (${h.metadata.article_id} · ${h.metadata.section})\n${h.text}`)
            .join("\n\n")
        : "No relevant excerpts found.";
      return { content, data: hits };
    }
    default:
      return { content: `Unknown tool: ${name}`, data: null };
  }
}
