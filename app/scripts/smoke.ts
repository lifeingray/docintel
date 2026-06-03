// Verifies the whole toolchain is wired up: Ollama (local LLM), the ML plane (embeddings +
// retrieval), and — if a key is present — the Claude API. Run: `npm run smoke`.
import { env } from "../lib/env";
import { health, search } from "../lib/mlClient";
import { getProvider } from "../lib/providers";

type Check = { name: string; ok: boolean; detail: string };
const checks: Check[] = [];
const record = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });

async function checkOllama() {
  try {
    const res = await fetch(`${env.ollamaHost}/api/tags`);
    const data = (await res.json()) as { models?: { name: string }[] };
    const names = (data.models ?? []).map((m) => m.name);
    const has = names.some((n) => n.startsWith(env.ollamaModel.split(":")[0]));
    record("Ollama daemon", true, `up, ${names.length} model(s)`);
    record("Ollama model", has, has ? env.ollamaModel : `missing ${env.ollamaModel} — run: ollama pull ${env.ollamaModel}`);
  } catch (e) {
    record("Ollama daemon", false, `unreachable at ${env.ollamaHost} — run: ollama serve`);
  }
}

async function checkMlPlane() {
  try {
    const h = await health();
    record("ML API /health", h.status === "ok", `${h.status}, ${h.chunks_indexed ?? 0} chunks`);
    const hits = await search("how do I reset my password", 2);
    const top = hits[0];
    record("ML retrieval", hits.length > 0, top ? `top: ${top.metadata.article_id} (${top.score})` : "no hits");
  } catch (e) {
    record("ML API /health", false, `unreachable at ${env.mlApiUrl} — run: uvicorn api:app (in ml/)`);
  }
}

async function checkLocalGeneration() {
  try {
    const r = await getProvider("ollama").complete({
      messages: [{ role: "user", content: "Reply with the single word: ok" }],
      maxTokens: 5,
    });
    record("Local generation", r.text.toLowerCase().includes("ok"), `"${r.text.trim()}" in ${r.latencyMs}ms`);
  } catch (e) {
    record("Local generation", false, String(e));
  }
}

async function checkClaude() {
  if (!env.anthropicKey) {
    record("Claude API", true, "skipped (no ANTHROPIC_API_KEY — local-only mode)");
    return;
  }
  try {
    const r = await getProvider("anthropic").complete({
      messages: [{ role: "user", content: "Reply with the single word: ok" }],
      maxTokens: 5,
    });
    record("Claude API", r.text.toLowerCase().includes("ok"), `"${r.text.trim()}" · $${r.costUsd.toFixed(6)} · ${r.latencyMs}ms`);
  } catch (e) {
    record("Claude API", false, String(e));
  }
}

async function main() {
  console.log(`\nDocIntel smoke test — provider default: ${env.llmProvider}\n`);
  await checkOllama();
  await checkMlPlane();
  await checkLocalGeneration();
  await checkClaude();

  let failed = 0;
  for (const c of checks) {
    const mark = c.ok ? "✓" : "✗";
    if (!c.ok) failed++;
    console.log(`  ${mark}  ${c.name.padEnd(20)} ${c.detail}`);
  }
  console.log(`\n${failed === 0 ? "All checks passed." : `${failed} check(s) failed.`}\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
