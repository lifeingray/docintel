// Feedback storage for the flywheel. Append-only JSONL on disk (one event per line) — simple,
// inspectable, and enough to demonstrate the loop. The promote step turns rated triage events
// into training rows (data/feedback_tickets.csv) that train_classifier.py folds back in.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DATA = resolve(process.cwd(), "..", "data");
const LOG = resolve(DATA, "feedback", "feedback.jsonl");
const TRAIN_CSV = resolve(DATA, "feedback_tickets.csv");

export type Rating = "up" | "down";

export interface FeedbackRecord {
  id: string;
  ts: string;
  kind: "rag" | "triage";
  provider: string;
  input: string; // the question (rag) or ticket (triage)
  output: string; // the answer (rag) or predicted label (triage)
  rating: Rating;
  correction?: { label?: string; note?: string }; // corrected category and/or a free-text note
  meta?: Record<string, unknown>; // e.g. retrieved article ids
}

export function appendFeedback(rec: FeedbackRecord): void {
  mkdirSync(dirname(LOG), { recursive: true });
  appendFileSync(LOG, JSON.stringify(rec) + "\n");
}

export function readFeedback(): FeedbackRecord[] {
  if (!existsSync(LOG)) return [];
  return readFileSync(LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as FeedbackRecord);
}

export function summarize(records: FeedbackRecord[]) {
  const by = (k: FeedbackRecord["kind"], r: Rating) =>
    records.filter((x) => x.kind === k && x.rating === r).length;
  const promotable = records.filter(
    (r) => r.kind === "triage" && (r.rating === "up" || r.correction?.label),
  ).length;
  return {
    total: records.length,
    rag: { up: by("rag", "up"), down: by("rag", "down") },
    triage: { up: by("triage", "up"), down: by("triage", "down") },
    promotableTriage: promotable,
  };
}

// Turn rated triage feedback into labelled training rows:
//   👍  -> (ticket, predicted label)        — confirms a correct route
//   👎  + corrected category -> (ticket, corrected label)
//   👎  with no correction -> skipped (we don't know the right answer)
// Returns the number of rows written. Idempotent: rewrites the CSV from the full log each time.
export function promoteToTraining(): { rows: number } {
  const records = readFeedback();
  const rows: { text: string; label: string }[] = [];
  for (const r of records) {
    if (r.kind !== "triage") continue;
    if (r.rating === "up") rows.push({ text: r.input, label: r.output });
    else if (r.correction?.label) rows.push({ text: r.input, label: r.correction.label });
  }
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const csv = ["text,label", ...rows.map((r) => `${esc(r.text)},${esc(r.label)}`)].join("\n") + "\n";
  mkdirSync(dirname(TRAIN_CSV), { recursive: true });
  writeFileSync(TRAIN_CSV, csv);
  return { rows: rows.length };
}
