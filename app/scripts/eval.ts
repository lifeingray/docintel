// Eval runner. Exercises the REAL pipelines (answerQuestion for RAG, classify for triage)
// across each available provider, scores them (deterministic + LLM-as-judge), records cost
// and latency, and writes a timestamped results file the dashboard reads. Run: `npm run eval`.
//
// Evaluating the actual code paths — not a reimplementation — is the whole point: the eval
// can't drift from what ships.
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { env } from "../lib/env";
import { judgeFaithfulness, scoreRagItem, type JudgeResult } from "../lib/eval/scorers";
import { classify } from "../lib/mlClient";
import { answerQuestion } from "../lib/rag";
import type { ProviderName } from "../lib/providers";

const GOLDEN = resolve(process.cwd(), "..", "evals", "golden");
const RESULTS = resolve(process.cwd(), "..", "evals", "results");

interface RagGolden { id: string; question: string; expect: { articles?: string[]; refusal?: boolean } }
interface TriageGolden { id: string; text: string; expected: string }

const ragGolden: RagGolden[] = JSON.parse(readFileSync(resolve(GOLDEN, "rag.json"), "utf8"));
const triageGolden: TriageGolden[] = JSON.parse(readFileSync(resolve(GOLDEN, "triage.json"), "utf8"));

function pct(n: number, d: number) { return d === 0 ? 0 : n / d; }
function gitCommit(): string { try { return execSync("git rev-parse --short HEAD").toString().trim(); } catch { return "nogit"; } }

function macroF1(pairs: { t: string; p: string }[]) {
  const labels = [...new Set(pairs.flatMap((x) => [x.t, x.p]))];
  const s: Record<string, { tp: number; fp: number; fn: number }> = {};
  labels.forEach((l) => (s[l] = { tp: 0, fp: 0, fn: 0 }));
  let correct = 0;
  for (const { t, p } of pairs) {
    if (t === p) { correct++; s[t].tp++; } else { s[p].fp++; s[t].fn++; }
  }
  let f1sum = 0;
  for (const l of labels) {
    const { tp, fp, fn } = s[l];
    const prec = tp + fp ? tp / (tp + fp) : 0;
    const rec = tp + fn ? tp / (tp + fn) : 0;
    f1sum += prec + rec ? (2 * prec * rec) / (prec + rec) : 0;
  }
  return { accuracy: correct / pairs.length, macroF1: f1sum / labels.length };
}

// Simple spend guard layered on top of any console-side cap (ADR-0003).
let spent = 0;
function wouldExceed(): boolean { return spent >= env.maxEvalSpendUsd; }

async function runProvider(provider: ProviderName, judge: ProviderName) {
  process.stdout.write(`\n▶ ${provider} `);
  const ragRows: Record<string, unknown>[] = [];
  let genCost = 0, genLatency = 0, judgeCost = 0;
  let retrHit = 0, retrN = 0, citeOk = 0, refusalOk = 0, refusalN = 0;
  const judged: number[] = [];

  for (const item of ragGolden) {
    if (provider === "anthropic" && wouldExceed()) break;
    const r = await answerQuestion(item.question, { provider });
    genCost += r.costUsd; genLatency += r.latencyMs; spent += r.costUsd;
    const sc = scoreRagItem(item.expect, r.answer, r.contexts);
    if (sc.retrievalHit !== null) { retrN++; if (sc.retrievalHit) retrHit++; }
    if (sc.citationValid) citeOk++;
    if (sc.refusalCorrect !== null) { refusalN++; if (sc.refusalCorrect) refusalOk++; }

    let judgeRes: JudgeResult | null = null;
    if (!item.expect.refusal && !(judge === "anthropic" && wouldExceed())) {
      const j = await judgeFaithfulness(judge, item.question, r.contexts, r.answer);
      judgeCost += j.costUsd; spent += j.costUsd;
      judgeRes = { faithful: j.faithful, score: j.score, reason: j.reason };
      judged.push(j.score);
    }
    ragRows.push({ id: item.id, ...sc, judge: judgeRes, costUsd: r.costUsd, latencyMs: r.latencyMs, answer: r.answer.slice(0, 240) });
    process.stdout.write(".");
  }

  // Triage.
  const triRows: Record<string, unknown>[] = [];
  const pairs: { t: string; p: string }[] = [];
  let triLatency = 0;
  for (const item of triageGolden) {
    const start = Date.now();
    const c = await classify(item.text);
    triLatency += Date.now() - start;
    pairs.push({ t: item.expected, p: c.label });
    triRows.push({ id: item.id, expected: item.expected, predicted: c.label, confidence: c.confidence, correct: c.label === item.expected });
    process.stdout.write(":");
  }
  const tri = macroF1(pairs);

  return {
    provider,
    model: ragRows.length ? "(see env)" : "",
    rag: {
      n: ragGolden.length,
      retrievalHitRate: pct(retrHit, retrN),
      citationValidRate: pct(citeOk, ragGolden.length),
      refusalCorrectRate: pct(refusalOk, refusalN),
      faithfulnessAvg: judged.length ? judged.reduce((a, b) => a + b, 0) / judged.length : null,
      nJudged: judged.length,
      avgLatencyMs: Math.round(genLatency / ragGolden.length),
      genCostUsd: genCost,
    },
    triage: { n: triageGolden.length, accuracy: tri.accuracy, macroF1: tri.macroF1, avgLatencyMs: Math.round(triLatency / triageGolden.length) },
    judgeCostUsd: judgeCost,
    totalCostUsd: genCost + judgeCost,
    rows: { rag: ragRows, triage: triRows },
  };
}

async function main() {
  const providers: ProviderName[] = ["ollama"];
  if (env.anthropicKey) providers.push("anthropic");
  const judge: ProviderName = env.anthropicKey ? "anthropic" : "ollama";

  console.log(`Eval suite — providers: ${providers.join(", ")} · judge: ${judge} · spend cap: $${env.maxEvalSpendUsd}`);
  const runs = [];
  for (const p of providers) runs.push(await runProvider(p, judge));

  const stamp = new Date().toISOString();
  const out = {
    timestamp: stamp,
    gitCommit: gitCommit(),
    judge,
    judgeSelfBias: providers.includes(judge),
    spentUsd: spent,
    models: { ollama: env.ollamaModel, anthropic: env.anthropicModel },
    runs,
  };
  mkdirSync(RESULTS, { recursive: true });
  const file = resolve(RESULTS, `run-${stamp.replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(out, null, 2));

  console.log("\n\n=== Summary ===");
  for (const r of runs) {
    console.log(
      `${r.provider.padEnd(10)} | RAG retrieval ${(r.rag.retrievalHitRate * 100).toFixed(0)}% · cite ${(r.rag.citationValidRate * 100).toFixed(0)}% · refusal ${(r.rag.refusalCorrectRate * 100).toFixed(0)}% · faith ${r.rag.faithfulnessAvg?.toFixed(2) ?? "n/a"}/5 | triage acc ${(r.triage.accuracy * 100).toFixed(0)}% f1 ${r.triage.macroF1.toFixed(2)} | $${r.totalCostUsd.toFixed(5)} · ${r.rag.avgLatencyMs}ms/q`,
    );
  }
  console.log(`\nWrote ${file}`);
  console.log(`Total spend this run: $${spent.toFixed(5)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
