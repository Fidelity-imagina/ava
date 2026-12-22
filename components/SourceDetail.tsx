import { Button } from "@fidelity-imagina/ui";
import { KIND_LABEL, ownedBy, type Source } from "@/lib/answer";

/** One cited source as the chat's panel shows it: the passage, how far it's been checked, and where to read the rest. */
export function SourceDetail({ source, label, onClose }: { source: Source; label: string; onClose: () => void }) {
  return (
    <>
      <div className="detail__top">
        <span className="label">{label}</span>
        <Button size="sm" variant="ghost" onClick={onClose} data-close>Close</Button>
      </div>
      <h2>{source.title}</h2>
      <p className="passage">{source.text}</p>
      <dl>
        <div>
          <dt>Status</dt>
          <dd>
            {source.verified
              ? <span className="ok"><span className="mk" />{source.status}</span>
              : <span className="ok flag"><span className="mk mk--flag" />Not yet verified: {source.status}</span>}
          </dd>
        </div>
        {source.kind === "catalog" && <div><dt>Owners</dt><dd>{ownedBy(source)}</dd></div>}
        <div><dt>From</dt><dd>{KIND_LABEL[source.kind]}</dd></div>
      </dl>
      {!source.verified && <p className="meta">Treat this as a lead, not a fact, until someone who owns it has checked it.</p>}
      {source.url && <p><a className="link" href={source.url} target="_blank" rel="noreferrer">Open it in Knowledge Studios</a></p>}
    </>
  );
}
