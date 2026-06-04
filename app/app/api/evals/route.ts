import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic"; // always read the latest results from disk

const RESULTS = resolve(process.cwd(), "..", "evals", "results");

export async function GET() {
  try {
    const files = readdirSync(RESULTS)
      .filter((f) => f.startsWith("run-") && f.endsWith(".json"))
      .sort(); // ISO timestamps sort chronologically
    if (files.length === 0) {
      return NextResponse.json({ latest: null, previous: null, history: [] });
    }
    const load = (f: string) => JSON.parse(readFileSync(resolve(RESULTS, f), "utf8"));
    const latest = load(files[files.length - 1]);
    const previous = files.length > 1 ? load(files[files.length - 2]) : null;
    const history = files.map((f) => {
      const r = load(f);
      return { timestamp: r.timestamp, gitCommit: r.gitCommit };
    });
    return NextResponse.json({ latest, previous, history });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
