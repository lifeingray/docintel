import { NextResponse } from "next/server";

import { answerQuestion } from "../../../lib/rag";
import type { ProviderName } from "../../../lib/providers";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { question, provider } = (await req.json()) as {
      question?: string;
      provider?: ProviderName;
    };
    if (!question?.trim()) {
      return NextResponse.json({ error: "question is required" }, { status: 400 });
    }
    const result = await answerQuestion(question.trim(), { provider });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
