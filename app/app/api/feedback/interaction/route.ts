import { NextResponse } from "next/server";

import { logInteraction, type FeedbackRecord } from "../../../../lib/feedback";

export const runtime = "nodejs";

// Log an interaction as pending (unrated). Called automatically by the Chat/Agent pages so
// every interaction lands in the review queue, even before it's rated.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<FeedbackRecord>;
    if (!body.kind || !body.input) {
      return NextResponse.json({ error: "kind and input are required" }, { status: 400 });
    }
    const rec = logInteraction({
      kind: body.kind,
      provider: body.provider ?? "unknown",
      input: body.input,
      output: body.output ?? "",
      outputDetail: body.outputDetail,
      meta: body.meta,
    });
    return NextResponse.json({ ok: true, id: rec.id });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
