import { NextResponse } from "next/server";

import { promoteToTraining } from "../../../../lib/feedback";

export const runtime = "nodejs";

// Promote rated triage feedback into data/feedback_tickets.csv. Retraining
// (`python train/train_classifier.py`) then folds these rows in, upweighted.
export async function POST() {
  try {
    const { rows } = promoteToTraining();
    return NextResponse.json({ ok: true, rows });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
