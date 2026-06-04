import { NextResponse } from "next/server";

import { rateInteraction, type Rating } from "../../../../lib/feedback";

export const runtime = "nodejs";

// Rate a previously-logged interaction by id (from the inline widget or the review queue).
export async function POST(req: Request) {
  try {
    const { id, rating, correction } = (await req.json()) as {
      id?: string;
      rating?: Rating;
      correction?: { label?: string; note?: string };
    };
    if (!id || (rating !== "up" && rating !== "down")) {
      return NextResponse.json({ error: "id and rating ('up'|'down') are required" }, { status: 400 });
    }
    const ok = rateInteraction(id, rating, correction);
    if (!ok) return NextResponse.json({ error: "interaction not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
