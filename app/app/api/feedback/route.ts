import { NextResponse } from "next/server";

import { readFeedback, summarize } from "../../../lib/feedback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const records = readFeedback();
  const reviewed = records.filter((r) => r.rating !== null).slice(-200).reverse();
  const pending = records.filter((r) => r.rating === null).reverse();
  return NextResponse.json({ summary: summarize(records), pending, reviewed });
}
