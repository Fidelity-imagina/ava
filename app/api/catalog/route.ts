import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { PORTAL_SSO_COOKIE } from "@fidelity-imagina/auth";
import type { CatalogAsset } from "@/lib/catalog";

const KNOWLEDGE_STUDIOS_URL = process.env.KNOWLEDGE_STUDIOS_URL ?? "https://knowledge-studios.imagina.au";

// Words that say nothing about what's being asked for. Knowledge Studios matches a phrase, not a question,
// so AVA asks it about each telling word and keeps what matches most of them.
const STOP = new Set(("a an and are can does for from how i is it its me my of on or our the to us we what whats when where which who whom whose why will with "
  + "about app apps tell know does do there this that does doing use used work works owns own owner owners").split(" "));
const terms = (q: string) => [...new Set(q.toLowerCase().replace(/[^a-z0-9&\s-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))].slice(0, 4);

type Hit = Omit<CatalogAsset, "url">;

// AVA's second source: Knowledge Studios' catalog (GET /api/read/assets). The browser can't call it
// cross-origin, so this forwards the person's own SSO cookie as a Bearer token: Knowledge Studios answers
// for that person, never for AVA. A failure means no catalog hits, never an error in the chat.
export async function GET(req: NextRequest) {
  const words = terms(req.nextUrl.searchParams.get("q")?.slice(0, 500) ?? "");
  if (!words.length) return NextResponse.json({ assets: [] });
  const token = (await cookies()).get(PORTAL_SSO_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const search = async (q: string): Promise<Hit[]> => {
    const url = new URL("/api/read/assets", KNOWLEDGE_STUDIOS_URL);
    url.searchParams.set("q", q);
    url.searchParams.set("limit", "5");
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000) });
    if (res.status === 401) throw new Error("401");
    if (!res.ok) throw new Error(String(res.status));
    return ((await res.json()) as { results?: Hit[] }).results ?? [];
  };

  try {
    // Score each asset by how many words found it, then by its best rank in any one search.
    const seen = new Map<string, { hit: Hit; n: number; rank: number }>();
    (await Promise.all(words.map(search))).forEach((hits) => hits.forEach((hit, rank) => {
      const s = seen.get(hit.id);
      if (s) { s.n += 1; s.rank = Math.min(s.rank, rank); } else seen.set(hit.id, { hit, n: 1, rank });
    }));
    // Only what the question names in an asset's name or summary: a word found only deep in a README is too weak to cite.
    // Then most words matched, names before summaries, Knowledge Studios' own order.
    const inName = (h: Hit) => words.some((w) => h.name.toLowerCase().includes(w));
    const said = [...seen.values()].filter((s) => inName(s.hit) || words.some((w) => (s.hit.summary ?? "").toLowerCase().includes(w)));
    const best = Math.max(0, ...said.map((s) => s.n));
    const assets: CatalogAsset[] = said
      .filter((s) => s.n === best)
      .sort((a, b) => Number(inName(b.hit)) - Number(inName(a.hit)) || a.rank - b.rank)
      .slice(0, 3)
      .map(({ hit: { id, type, name, summary, certification, owners } }) => ({
        id, type, name, summary: summary ?? "", certification, owners: owners ?? "",
        url: `${KNOWLEDGE_STUDIOS_URL}/catalog/${encodeURIComponent(type)}/${encodeURIComponent(id.slice(type.length + 1))}`,
      }));
    return NextResponse.json({ assets }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (err) {
    const unauthorized = err instanceof Error && err.message === "401";
    return NextResponse.json({ error: unauthorized ? "Unauthorized" : "Unavailable" }, { status: unauthorized ? 401 : 502 });
  }
}
