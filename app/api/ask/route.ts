import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { PORTAL_SSO_COOKIE } from "@fidelity-imagina/auth";
import { answerQuestion, type Turn } from "@/lib/agent";
import { getAvaViewer } from "@/lib/permissions";
import { searchAs } from "@/lib/search";

export const maxDuration = 120;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

// POST { question, history? }: AVA's answer with its sources, or no statements when she doesn't have the information.
// An error means she couldn't look, which is a different thing and the screen says so. The question and what's found go
// to an AI model through Vercel AI Gateway, so this is off until AI_KNOWLEDGE_ENABLED=1.
export async function POST(req: Request) {
  const viewer = await getAvaViewer();
  if (!viewer?.canAccess) return fail("Sign in through Atlas.", 401);
  if (process.env.AI_KNOWLEDGE_ENABLED !== "1") return fail("AVA's answers aren't switched on yet.", 503);
  const token = (await cookies()).get(PORTAL_SSO_COOKIE)?.value;
  if (!token) return fail("Sign in through Atlas.", 401);

  const body = await req.json().catch(() => null);
  const question = str(body?.question, 1000);
  if (!question) return fail("Ask a question.", 400);
  const history = (Array.isArray(body?.history) ? body.history : []).slice(-6)
    .map((t: Partial<Turn> | null): Turn => ({ question: str(t?.question, 1000), answer: str(t?.answer, 3000) }))
    .filter((t: Turn) => t.question && t.answer);

  try {
    const answer = await answerQuestion({ question, history, search: searchAs(token), abortSignal: AbortSignal.any([req.signal, AbortSignal.timeout(100_000)]) });
    // Nothing found while somewhere was down isn't "I don't have it".
    if (!answer.statements.length && answer.unreachable.length) return fail(`I couldn't reach ${answer.unreachable.join(" or ")}.`, 502);
    return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("AVA couldn't answer:", err instanceof Error ? err.message : err);
    return fail("Something went wrong while looking.", 502);
  }
}
