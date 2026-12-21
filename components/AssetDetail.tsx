import { Button } from "@fidelity-imagina/ui";
import { ownedBy, type CatalogAsset } from "@/lib/catalog";

const TYPE_LABEL: Record<string, string> = { app: "App", site: "Site", kit: "Shared package", database: "Database", service: "Service", venture: "Venture", team: "Team", stewardship: "Stewardship", person: "Person", category: "Category", document: "Document" };

/** One catalog asset as the chat's source panel shows it: what it is, whether its owners have verified it, and who they are. */
export function AssetDetail({ asset, label, onClose }: { asset: CatalogAsset; label: string; onClose: () => void }) {
  const verified = asset.certification.verified;
  return (
    <>
      <div className="detail__top">
        <span className="label">{label}</span>
        <Button size="sm" variant="ghost" onClick={onClose} data-close>Close</Button>
      </div>
      <h2>{asset.name}</h2>
      <p>{asset.summary.trim() || "No summary written yet."}</p>
      <dl>
        <div>
          <dt>Status</dt>
          <dd>
            {verified
              ? <span className="ok"><span className="mk" />Verified by its owners</span>
              : <span className="ok flag"><span className="mk mk--flag" />Unverified: {asset.certification.label}</span>}
          </dd>
        </div>
        <div><dt>Owners</dt><dd>{ownedBy(asset)}</dd></div>
        <div><dt>Type</dt><dd>{TYPE_LABEL[asset.type] ?? asset.type}</dd></div>
        <div><dt>Source</dt><dd>The catalog in Knowledge Studios</dd></div>
      </dl>
      {!verified && <p className="meta">Treat this as a lead, not a fact, until its owners verify it.</p>}
      <p><a className="link" href={asset.url} target="_blank" rel="noreferrer">Read it in Knowledge Studios</a></p>
    </>
  );
}
