// Grounded question-answering: retrieve, then answer ONLY from what was retrieved, with
// inline [n] citations that map to the returned contexts. Shared by the chat route, the
// agent's answer step, and the eval runner so they all behave identically.
import { search, type SearchHit } from "./mlClient";
import { getProvider, type ProviderName } from "./providers";

export interface RagResult {
  answer: string;
  contexts: SearchHit[];
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number;
  latencyMs: number;
  provider: string;
  model: string;
}

const SYSTEM = `You are DocIntel, a support assistant that answers strictly from the provided
knowledge-base excerpts. Rules:
- Use ONLY the information in the numbered excerpts. Do not use outside knowledge.
- Cite the excerpts you used inline with their number in square brackets, e.g. [1] or [2][3].
- If the excerpts do not contain the answer, say exactly: "I don't have that in the knowledge base."
  Do not guess.
- Be concise and direct. Prefer steps when the answer is a procedure.`;

function buildContextBlock(hits: SearchHit[]): string {
  return hits
    .map(
      (h, i) =>
        `[${i + 1}] (${h.metadata.article_id} · ${h.metadata.section})\n${h.text}`,
    )
    .join("\n\n");
}

export async function answerQuestion(
  question: string,
  opts: { k?: number; provider?: ProviderName } = {},
): Promise<RagResult> {
  const contexts = await search(question, opts.k ?? 4);
  const provider = getProvider(opts.provider);

  const userContent =
    contexts.length === 0
      ? `No excerpts were retrieved.\n\nQuestion: ${question}`
      : `Knowledge-base excerpts:\n\n${buildContextBlock(contexts)}\n\nQuestion: ${question}`;

  const res = await provider.complete({
    system: SYSTEM,
    messages: [{ role: "user", content: userContent }],
    maxTokens: 600,
    temperature: 0.1,
  });

  return {
    answer: res.text.trim(),
    contexts,
    usage: res.usage,
    costUsd: res.costUsd,
    latencyMs: res.latencyMs,
    provider: res.provider,
    model: res.model,
  };
}
