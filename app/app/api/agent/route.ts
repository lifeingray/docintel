import { NextResponse } from "next/server";

import { runAgent } from "../../../lib/agent/run";
import type { ProviderName } from "../../../lib/providers";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const { ticket, provider } = (await req.json()) as {
      ticket?: string;
      provider?: ProviderName;
    };
    if (!ticket?.trim()) {
      return NextResponse.json({ error: "ticket is required" }, { status: 400 });
    }
    const result = await runAgent(ticket.trim(), { provider });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
