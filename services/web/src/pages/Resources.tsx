import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";

import { api } from "../api/client";
import type { LegalCase, ResourceItem } from "../api/types";

const KINDS = ["", "forb", "legal", "press", "report", "media"] as const;

export default function Resources() {
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [cases, setCases] = useState<LegalCase[]>([]);
  const [kind, setKind] = useState("");
  const [error, setError] = useState("");
  const [kit, setKit] = useState<{
    boilerplate: string;
    contact_email: string;
    phone_whatsapp: string;
    address: string;
    assets: ResourceItem[];
  } | null>(null);

  useEffect(() => {
    api
      .listResources(kind || undefined)
      .then((r) => setResources(r.results))
      .catch(() => setError("Could not load resources."));
    api.listLegalCases().then((r) => setCases(r.results)).catch(() => undefined);
    api.mediaKit().then(setKit).catch(() => undefined);
  }, [kind]);

  return (
    <main className="list-page">
      <h1>Resources</h1>
      <CmsSections pageKey="resources" />
      <p>
        Freedom of religion &amp; belief library, legal work, press statements and reports.{" "}
        <a href="/api/content/feed.xml">RSS feed</a>
      </p>
      {error && <p className="error">{error}</p>}

      <div className="filter-tabs" role="tablist" aria-label="Filter resources by type">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            className={kind === k ? "filter-tab active" : "filter-tab"}
            onClick={() => setKind(k)}
          >
            {k === "" ? "All" : k.replace(/_/g, " ")}
          </button>
        ))}
      </div>

      <div className="card-grid">
        {resources.map((r) => (
          <article key={r.id} className="media-card">
            <p className="resource-chips">
              <span className="chip chip-kind">{r.kind.replace(/_/g, " ")}</span>
              {r.year ? <span className="chip">{r.year}</span> : null}
              {r.topic ? <span className="chip">{r.topic}</span> : null}
            </p>
            <h2>{r.title}</h2>
            <p>{r.summary}</p>
            {(r.file_url || r.external_url) && (
              <p>
                <a href={r.file_url || r.external_url} target="_blank" rel="noreferrer">
                  Open document →
                </a>
              </p>
            )}
          </article>
        ))}
      </div>
      {resources.length === 0 && <p>No resources published in this category yet.</p>}

      <h2>Legal cases</h2>
      <div className="card-grid">
        {cases.map((c) => (
          <article key={c.id}>
            <h3>{c.title}</h3>
            <p className="muted">
              {[c.court, c.year].filter(Boolean).join(" · ")}
            </p>
            <p>{c.summary}</p>
            {c.outcome && (
              <p>
                <strong>Outcome:</strong> {c.outcome}
              </p>
            )}
            {c.document_url && (
              <p>
                <a href={c.document_url} target="_blank" rel="noreferrer">
                  Judgement PDF →
                </a>
              </p>
            )}
          </article>
        ))}
      </div>

      {kit && (
        <section className="form-card">
          <h2>Media kit</h2>
          <p>{kit.boilerplate}</p>
          <p>
            {kit.contact_email} · {kit.phone_whatsapp} · {kit.address}
          </p>
          {kit.assets.map((a) => (
            <p key={a.id}>
              <a href={a.file_url || a.external_url} target="_blank" rel="noreferrer">
                {a.title}
              </a>
            </p>
          ))}
        </section>
      )}
    </main>
  );
}
