import type { Source } from "@/lib/answer";

// Where AVA looks. Both are asked as the person, with their own SSO token, so she never sees more than those apps would
// tell them. Knowledge Studios holds the catalog and approved documents; Atlas Tasks holds the Brain's pages.
export const KNOWLEDGE_STUDIOS_URL = process.env.KNOWLEDGE_STUDIOS_URL ?? "https://knowledge-studios.imagina.au";
const TASKS_URL = process.env.TASKS_URL ?? "https://tasks.imagina.au";

export interface Found { sources: Source[]; unreachable: string[] }
export type Search = (q: string) => Promise<Found>;

async function passagesFrom<T>(url: string, token: string, q: string, limit: number): Promise<T[]> {
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ q, limit }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  if (res.status === 403) return []; // Not theirs to see (the Brain is App leads only), which isn't a failure.
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  const { passages } = (await res.json()) as { passages?: T[] };
  if (!Array.isArray(passages)) throw new Error(`${new URL(url).host} answered without passages`);
  return passages;
}

type KsPassage = Omit<Source, "kind"> & { kind: "catalog" | "document" };
interface BrainPassage { id: string; slug: string; title: string; text: string; builtAt: string }

/** A search as this person. One place failing doesn't stop the other, but it's reported. */
export function searchAs(token: string): Search {
  return async (q) => {
    const [ks, brain] = await Promise.allSettled([
      passagesFrom<KsPassage>(`${KNOWLEDGE_STUDIOS_URL}/api/read/search`, token, q, 8),
      passagesFrom<BrainPassage>(`${TASKS_URL}/api/context/search`, token, q, 5),
    ]);
    const unreachable: string[] = [];
    const failed = (name: string, r: PromiseRejectedResult) => { unreachable.push(name); console.error(`AVA couldn't search ${name}:`, r.reason instanceof Error ? r.reason.message : r.reason); };
    if (ks.status === "rejected") failed("Knowledge Studios", ks);
    if (brain.status === "rejected") failed("the Brain", brain);
    const sources: Source[] = [
      ...(ks.status === "fulfilled" ? ks.value : []).map(({ id, kind, title, text, verified, status, owners, url }): Source => ({ id, kind, title, text, verified, status, owners, url })),
      ...(brain.status === "fulfilled" ? brain.value : []).map((p): Source => ({
        id: p.id, kind: "brain", title: p.title, text: p.text, verified: false,
        status: `Written from the code, ${new Date(p.builtAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Sydney" })}`,
        owners: "", url: `${KNOWLEDGE_STUDIOS_URL}/brain/${p.slug.split("/").map(encodeURIComponent).join("/")}`,
      })),
    ];
    return { sources, unreachable };
  };
}
