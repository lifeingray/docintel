import { NextResponse } from "next/server";

import { promoteRagToGolden } from "../../../../lib/feedback";

export const runtime = "nodejs";

// Promote reviewed RAG questions into the eval golden set as "answerable" cases. After this,
// re-run `npm run eval`; flagged gaps show as failures until the KB/retrieval is improved.
export async function POST() {
  try {
    const { added, total } = promoteRagToGolden();
    return NextResponse.json({ ok: true, added, total });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
