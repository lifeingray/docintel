// Typed client for the Python ML plane (FastAPI). The one place that knows the HTTP contract.
import { env } from "./env";

export interface SearchHit {
  id: string;
  text: string;
  metadata: { article_id: string; title: string; category: string; section: string; source: string };
  score: number;
}

export interface Classification {
  label: string;
  confidence: number;
  source: "trained-model" | "heuristic";
}

export async function search(q: string, k = 4): Promise<SearchHit[]> {
  const url = `${env.mlApiUrl}/search?q=${encodeURIComponent(q)}&k=${k}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ML /search ${res.status}: ${await res.text()}`);
  return (await res.json()).hits as SearchHit[];
}

export async function classify(text: string): Promise<Classification> {
  const res = await fetch(`${env.mlApiUrl}/classify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`ML /classify ${res.status}: ${await res.text()}`);
  return (await res.json()) as Classification;
}

export async function health(): Promise<{ status: string; chunks_indexed?: number }> {
  const res = await fetch(`${env.mlApiUrl}/health`);
  return (await res.json()) as { status: string; chunks_indexed?: number };
}
