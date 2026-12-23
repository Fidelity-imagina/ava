import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { PORTAL_SSO_COOKIE } from "@fidelity-imagina/auth";
import { getAvaViewer } from "@/lib/permissions";
import { KNOWLEDGE_STUDIOS_URL } from "@/lib/search";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

// POST { kind, question, answer?, sources? }: "Log this as a gap" and "Flag a gap or inaccuracy". Knowledge Studios keeps
// it (its /api/gaps checks and trims everything), sent as the person with their own SSO token, and App leads see it on Review.
export async function POST(req: Request) {
  const viewer = await getAvaViewer();
  if (!viewer?.canAccess) return fail("Sign in through Atlas.", 401);
  const token = (await cookies()).get(PORTAL_SSO_COOKIE)?.value;
  if (!token) return fail("Sign in through Atlas.", 401);
  const body = await req.json().catch(() => null);
  try {
    const res = await fetch(`${KNOWLEDGE_STUDIOS_URL}/api/gaps`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    if (res.ok) return NextResponse.json({ ok: true }, { status: 201 });
    const said = (await res.json().catch(() => null)) as { error?: string } | null;
    return fail(res.status < 500 && said?.error ? said.error : "Knowledge Studios didn't take that. Try again in a moment.", res.status < 500 ? res.status : 502);
  } catch (err) {
    console.error("AVA couldn't pass on a gap:", err instanceof Error ? err.message : err);
    return fail("I couldn't reach Knowledge Studios. Try again in a moment.", 502);
  }
}
