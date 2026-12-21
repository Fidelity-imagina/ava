// The Knowledge Studios catalog, as AVA cites it: every app (and later sites, teams, people…) with its owners
// and whether those owners have verified it. Read live for the person asking, with their own SSO token, so
// AVA never sees more than they could. Browser-safe: types and wording only; the fetch is in app/api/catalog.

/** One hit from Knowledge Studios' GET /api/read/assets. */
export interface CatalogAsset {
  id: string;
  type: string;
  name: string;
  summary: string;
  certification: { state: string; label: string; verified: boolean };
  /** Owners' names, comma separated; empty if nobody owns it yet. */
  owners: string;
  /** The asset's page in Knowledge Studios, to read it in full. */
  url: string;
}

export const isAsset = (s: unknown): s is CatalogAsset => typeof s === "object" && s !== null && "certification" in s;

/** "Owned by A and B", or a plain note that nobody owns it yet. */
export function ownedBy(a: CatalogAsset): string {
  const names = a.owners.split(",").map((s) => s.trim()).filter(Boolean);
  if (!names.length) return "Nobody owns this yet.";
  return `Owned by ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`}.`;
}

/** What AVA says about one asset: the summary, then, if its owners haven't verified it, that it's unverified, and who owns it. */
export function assetAnswer(a: CatalogAsset): string {
  const summary = a.summary.trim() || "No summary written yet.";
  const said = `${a.name}: ${summary}`;
  return a.certification.verified ? `${said} ${ownedBy(a)}` : `${said} Unverified: its owners haven't checked this yet. ${ownedBy(a)}`;
}
