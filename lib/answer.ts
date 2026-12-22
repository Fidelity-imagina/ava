// What AVA answers with, and the rule that keeps her honest. Browser-safe: types, wording and one pure function.

/** Something AVA found and cited. */
export interface Source {
  id: string;
  kind: "catalog" | "document" | "brain";
  title: string;
  /** The passage itself, as found. */
  text: string;
  verified: boolean;
  /** How far it's been checked, in words: "Verified", "Draft", "Approved", "Written from the code". */
  status: string;
  /** Owners' names, comma separated; empty if nobody owns it. */
  owners: string;
  /** Where to read the rest; empty if there is nowhere everyone can open. */
  url: string;
}

/** One statement of an answer and the sources (by place in `sources`) that back it. */
export interface Statement { text: string; sources: number[] }

export interface Answer {
  /** A friendly reply to small talk, when that's all it was. Holds no information, so it has no sources. */
  chat?: string;
  /** Empty when AVA doesn't have the information. */
  statements: Statement[];
  sources: Source[];
  /** What was asked for that she couldn't find, in a few words. */
  missing: string | null;
  /** Places she couldn't reach just now: not finding something there proves nothing. */
  unreachable: string[];
}

export interface Draft { chat?: string | null; statements: { text: string; sources: string[] }[]; missing: string | null }

/** Small talk is short. Anything longer is trying to say something. */
const CHAT_MAX = 400;

/**
 * Turns the model's draft into an answer, keeping only what is backed by a passage found while answering this question.
 * A statement with no real source is dropped, however sure it sounds; if none is left, AVA doesn't have the information.
 * Small talk needs no source, so it only gets through on its own: if she searched, or drafted any statement, someone was
 * asking for something and an unsourced reply isn't an answer to it.
 */
export function ground(draft: Draft | null, found: Map<string, Source>, unreachable: string[], searched = true): Answer {
  const chat = draft?.chat?.trim();
  if (chat && chat.length <= CHAT_MAX && !searched && !draft!.statements.length && !draft!.missing) return { chat, statements: [], sources: [], missing: null, unreachable: [] };
  const sources: Source[] = [];
  const statements: Statement[] = [];
  let dropped = false;
  for (const s of draft?.statements ?? []) {
    const text = s.text.trim();
    const cited = [...new Set(s.sources)].flatMap((id) => found.get(id) ?? []);
    if (!text) continue;
    if (!cited.length) { dropped = true; continue; }
    statements.push({ text, sources: cited.map((c) => { const i = sources.indexOf(c); return i >= 0 ? i : sources.push(c) - 1; }) });
  }
  const missing = draft?.missing?.trim() || (dropped && statements.length ? "Part of this, which I couldn't back with a source" : null);
  return { statements, sources, missing, unreachable };
}

export const KIND_LABEL: Record<Source["kind"], string> = { catalog: "Brain", document: "Document", brain: "Brain, how it's built" };

/** "Owned by A and B", or that nobody does yet. Only the catalog has owners. */
export function ownedBy(s: Source): string {
  const names = s.owners.split(",").map((n) => n.trim()).filter(Boolean);
  if (!names.length) return "Nobody owns this yet";
  return `Owned by ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`}`;
}
