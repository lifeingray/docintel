# DocIntel MCP server

Exposes DocIntel's knowledge-base tools over the [Model Context Protocol](https://modelcontextprotocol.io)
so any MCP client can use them — the same `search_kb` and `classify_ticket` tools the in-app
agent uses.

**Prerequisite:** the ML API must be running (`cd ml && ./.venv/bin/uvicorn api:app`), since
the tools call it.

## Run standalone
```bash
npm run mcp        # speaks MCP over stdio
```

## Register with Claude Code
```bash
claude mcp add docintel -- npx tsx /ABS/PATH/ai-showcase/app/mcp/server.ts
```

## Register with Claude Desktop
Add to `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "docintel": {
      "command": "npx",
      "args": ["tsx", "/ABS/PATH/ai-showcase/app/mcp/server.ts"]
    }
  }
}
```

Then ask the client things like *"search the DocIntel KB for refund policy"* or
*"classify this ticket: my card was declined"* and it will call these tools.

## Tools
- **`search_kb(query, k?)`** — semantic search over the KB; returns ranked passages with
  article IDs and scores.
- **`classify_ticket(text)`** — routing category + confidence.
