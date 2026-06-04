// Scorers for the eval suite. Two layers, per ADR-0003:
//  1) deterministic — cheap, objective, run every time (retrieval hit, citation validity, refusal)
//  2) LLM-as-judge — for faithfulness, which a rubric can't capture
// Every judged score is reported beside its deterministic anchors, never alone.
import type { SearchHit } from "../mlClient";
import { getProvider, type ProviderName } from "../providers";

export const REFUSAL_MARKER = "don't have that in the knowledge base";

export function isRefusal(answer: string): boolean {
  return answer.toLowerCase().includes(REFUSAL_MARKER);
}

// Inline [n] citation markers present in an answer.
export function citedIndices(answer: string): number[] {
  return [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
}

export interface RagItemScore {
  retrievalHit: boolean | null; // null for refusal items (n/a)
  citationValid: boolean; // cites at least one in-range source (or correctly refused)
  refusalCorrect: boolean | null; // null for answerable items
  articlesRetrieved: string[];
}

export function scoreRagItem(
  expect: { articles?: string[]; refusal?: boolean },
  answer: string,
  contexts: SearchHit[],
): RagItemScore {
  const articlesRetrieved = [...new Set(contexts.map((c) => c.metadata.article_id))];

  if (expect.refusal) {
    const refused = isRefusal(answer);
    return { retrievalHit: null, citationValid: refused, refusalCorrect: refused, articlesRetrieved };
  }

  // No specific expected article (e.g. a promoted "answerable" case) → retrieval hit is n/a;
  // the case is judged purely on producing a valid, non-refused, cited answer.
  const retrievalHit = expect.articles?.length
    ? expect.articles.some((a) => articlesRetrieved.includes(a))
    : null;
  const cites = citedIndices(answer);
  const citationValid = !isRefusal(answer) && cites.length > 0 && cites.every((n) => n >= 1 && n <= contexts.length);
  return { retrievalHit, citationValid, refusalCorrect: null, articlesRetrieved };
}

// ---- LLM-as-judge: faithfulness/groundedness -------------------------------------------

const JUDGE_SYSTEM = `You are a strict evaluator of grounding. Given knowledge-base excerpts and
an answer, decide whether EVERY factual claim in the answer is supported by the excerpts.
Reply with ONLY a JSON object: {"faithful": true|false, "score": 1-5, "reason": "<one sentence>"}
where 5 = fully grounded, 1 = mostly unsupported. Do not include any other text.`;

export interface JudgeResult {
  faithful: boolean;
  score: number;
  reason: string;
}

export async function judgeFaithfulness(
  judge: ProviderName,
  question: string,
  contexts: SearchHit[],
  answer: string,
): Promise<JudgeResult & { costUsd: number; latencyMs: number }> {
  const ctx = contexts.map((c, i) => `[${i + 1}] ${c.text}`).join("\n\n");
  const res = await getProvider(judge).complete({
    system: JUDGE_SYSTEM,
    messages: [
      { role: "user", content: `Excerpts:\n${ctx}\n\nQuestion: ${question}\n\nAnswer: ${answer}` },
    ],
    maxTokens: 200,
    temperature: 0,
  });
  const parsed = safeParseJudge(res.text);
  return { ...parsed, costUsd: res.costUsd, latencyMs: res.latencyMs };
}

function safeParseJudge(text: string): JudgeResult {
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const o = JSON.parse(match[0]);
      return {
        faithful: Boolean(o.faithful),
        score: Number(o.score) || 0,
        reason: String(o.reason ?? "").slice(0, 200),
      };
    } catch {
      /* fall through */
    }
  }
  return { faithful: false, score: 0, reason: "unparseable judge output" };
}
