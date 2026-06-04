import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { appendFeedback, readFeedback, summarize, type FeedbackRecord } from "../../../lib/feedback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<FeedbackRecord>;
    if (!body.kind || !body.rating || !body.input) {
      return NextResponse.json({ error: "kind, rating, and input are required" }, { status: 400 });
    }
    const rec: FeedbackRecord = {
      id: `fb_${randomUUID().slice(0, 8)}`,
      ts: new Date().toISOString(),
      kind: body.kind,
      provider: body.provider ?? "unknown",
      input: body.input,
      output: body.output ?? "",
      rating: body.rating,
      correction: body.correction,
      meta: body.meta,
    };
    appendFeedback(rec);
    return NextResponse.json({ ok: true, id: rec.id });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function GET() {
  const records = readFeedback();
  return NextResponse.json({ summary: summarize(records), records: records.slice(-200).reverse() });
}
