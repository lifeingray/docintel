// MCP server exposing DocIntel's knowledge-base tools over stdio, so any MCP client
// (Claude Desktop, Claude Code, etc.) can search the KB and classify tickets — the same
// tools the in-app agent uses, now available to other agents. Requires the ML API running.
//
// Run: npm run mcp   (see mcp/README.md to register it with a client)
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { classify, search } from "../lib/mlClient";

const server = new McpServer({ name: "docintel", version: "0.1.0" });

server.registerTool(
  "search_kb",
  {
    title: "Search knowledge base",
    description:
      "Search DocIntel's support knowledge base and return the most relevant passages with " +
      "their article IDs and similarity scores.",
    inputSchema: { query: z.string().describe("What to look up"), k: z.number().int().min(1).max(10).optional() },
  },
  async ({ query, k }) => {
    const hits = await search(query, k ?? 4);
    const text = hits.length
      ? hits
          .map((h, i) => `[${i + 1}] ${h.metadata.article_id} · ${h.metadata.section} (score ${h.score})\n${h.text}`)
          .join("\n\n")
      : "No relevant passages found.";
    return { content: [{ type: "text", text }] };
  },
);

server.registerTool(
  "classify_ticket",
  {
    title: "Classify support ticket",
    description: "Classify a support ticket into a routing category with a confidence score.",
    inputSchema: { text: z.string().describe("The ticket text") },
  },
  async ({ text }) => {
    const c = await classify(text);
    return {
      content: [
        { type: "text", text: `category=${c.label} confidence=${c.confidence} source=${c.source}` },
      ],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Note: stdio transport — do not write to stdout elsewhere; logs go to stderr.
  console.error("DocIntel MCP server running on stdio (tools: search_kb, classify_ticket)");
}

main().catch((e) => {
  console.error("MCP server failed:", e);
  process.exit(1);
});
