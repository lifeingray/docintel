// Feedback storage for the flywheel. Append-only JSONL of *interactions*; each starts
// unrated (rating: null) and is updated in place when you rate it. So every chat/agent run
// lands in a "needs review" queue, and rating moves it to "reviewed". The promote steps turn
// reviewed feedback into training data (triage) or new eval cases (rag).
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DATA = resolve(process.cwd(), "..", "data");
const LOG = resolve(DATA, "feedback", "feedback.jsonl");
const TRAIN_CSV = resolve(DATA, "feedback_tickets.csv");
const RAG_GOLDEN = resolve(process.cwd(), "..", "evals", "golden", "rag.json");

export type Rating = "up" | "down";

export interface FeedbackRecord {
  id: string;
  ts: string;
  kind: "rag" | "triage";
  provider: string;
  input: string; // question (rag) or ticket (triage)
  output: string; // answer (rag) or predicted label (triage)
  outputDetail?: string; // e.g. the agent's drafted reply, or extra context
  rating: Rating | null; // null = pending review
  ratedTs?: string;
  correction?: { label?: string; note?: string };
  meta?: Record<string, unknown>;
}

function readAll(): FeedbackRecord[] {
  if (!existsSync(LOG)) return [];
  return readFileSync(LOG, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as FeedbackRecord);
}

function writeAll(records: FeedbackRecord[]): void {
  mkdirSync(dirname(LOG), { recursive: true });
  writeFileSync(LOG, records.map((r) => JSON.stringify(r)).join("\n") + "\n");
}

export function readFeedback(): FeedbackRecord[] {
  return readAll();
}

// Log an interaction as pending (unrated) and return it.
export function logInteraction(
  rec: Pick<FeedbackRecord, "kind" | "provider" | "input" | "output"> & Partial<FeedbackRecord>,
): FeedbackRecord {
  const full: FeedbackRecord = {
    id: `fb_${randomUUID().slice(0, 8)}`,
    ts: new Date().toISOString(),
    rating: null,
    ...rec,
  };
  mkdirSync(dirname(LOG), { recursive: true });
  appendFileSync(LOG, JSON.stringify(full) + "\n");
  return full;
}

// Rate an existing interaction (from the inline widget or the review queue).
export function rateInteraction(id: string, rating: Rating, correction?: FeedbackRecord["correction"]): boolean {
  const all = readAll();
  const rec = all.find((r) => r.id === id);
  if (!rec) return false;
  rec.rating = rating;
  rec.ratedTs = new Date().toISOString();
  if (correction) rec.correction = correction;
  writeAll(all);
  return true;
}

export function summarize(records: FeedbackRecord[]) {
  const pending = records.filter((r) => r.rating === null).length;
  const by = (k: FeedbackRecord["kind"], r: Rating) => records.filter((x) => x.kind === k && x.rating === r).length;
  const promotableTriage = records.filter((r) => r.kind === "triage" && (r.rating === "up" || r.correction?.label)).length;
  const promotableRag = records.filter((r) => r.kind === "rag" && r.rating !== null).length;
  return {
    total: records.length,
    pending,
    rag: { up: by("rag", "up"), down: by("rag", "down") },
    triage: { up: by("triage", "up"), down: by("triage", "down") },
    promotableTriage,
    promotableRag,
  };
}

// --- Promotion ---------------------------------------------------------------------------

// Triage: rated feedback -> labelled training rows (👍 confirms, 👎 corrects). Idempotent.
export function promoteToTraining(): { rows: number } {
  const rows: { text: string; label: string }[] = [];
  for (const r of readAll()) {
    if (r.kind !== "triage") continue;
    if (r.rating === "up") rows.push({ text: r.input, label: r.output });
    else if (r.rating === "down" && r.correction?.label) rows.push({ text: r.input, label: r.correction.label });
  }
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  writeFileSync(TRAIN_CSV, ["text,label", ...rows.map((r) => `${esc(r.text)},${esc(r.label)}`)].join("\n") + "\n");
  return { rows: rows.length };
}

// RAG: reviewed questions -> new eval golden cases (answerable: should produce a cited, non-
// refused answer). The improvement path for RAG is content/retrieval, so the loop is: flag a
// gap -> track it in the eval -> fix the KB / retrieval -> re-ingest -> the case flips to pass.
// Empty `expect` = "answerable" (no specific article required). Dedups by question text.
export function promoteRagToGolden(): { added: number; total: number } {
  const golden: { id: string; question: string; expect: Record<string, unknown> }[] = existsSync(RAG_GOLDEN)
    ? JSON.parse(readFileSync(RAG_GOLDEN, "utf8"))
    : [];
  const existing = new Set(golden.map((g) => g.question.trim().toLowerCase()));
  let nextId = golden.length + 1;
  let added = 0;
  for (const r of readAll()) {
    if (r.kind !== "rag" || r.rating === null) continue;
    const key = r.input.trim().toLowerCase();
    if (existing.has(key)) continue;
    existing.add(key);
    golden.push({ id: `rag-${String(nextId++).padStart(2, "0")}`, question: r.input, expect: {} });
    added++;
  }
  if (added) writeFileSync(RAG_GOLDEN, JSON.stringify(golden, null, 2) + "\n");
  return { added, total: golden.length };
}
