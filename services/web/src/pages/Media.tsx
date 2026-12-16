import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";

import { api, getToken } from "../api/client";
import type { MediaItem } from "../api/types";
import { track } from "../tracking/tracker";

const KINDS = [
  "", "book", "podcast", "playlist", "masterclass", "course",
  "conference_recording", "programme", "article", "video", "audio", "document",
] as const;

export default function Media() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState<{ item: MediaItem; embed: string | null; external: string | null; file: string | null } | null>(null);
  const isMember = Boolean(getToken());

  useEffect(() => {
    api
      .listMedia()
      .then((r) => setItems(r.results))
      .catch(() => setError("Could not load the library right now."));
  }, []);

  const visible = items.filter(
    (i) => (!kind || i.kind === kind) &&
      (`${i.title} ${i.creator}`.toLowerCase().includes(query.toLowerCase())),
  );

  async function play(item: MediaItem) {
    setError("");
    track("media_play", { slug: item.slug, kind: item.kind });
    try {
      const res = await api.mediaPlay(item.slug);
      setPlaying({ item, embed: res.embed_url, external: res.external_url, file: res.file_url });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this item.");
    }
  }

  return (
    <main>
      <h1>Media library</h1>
      <CmsSections pageKey="media" />
      <p>
        Books, podcasts, playlists, masterclasses, courses, conference recordings, programmes and
        articles — created by AIK or endorsed by us. Members-only items need a{" "}
        <a href="/portal">member sign-in</a>.
      </p>
      {error && <p className="error">{error}</p>}

      <div className="filter-tabs" role="tablist" aria-label="Filter by type">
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
      <div className="cta-row">
        <label>
          Search{" "}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title or creator…" />
        </label>
      </div>

      {playing && (
        <section className="form-card">
          <h2>{playing.item.title}</h2>
          {playing.embed && (
            <iframe
              src={playing.embed}
              title={playing.item.title}
              style={{ width: "100%", aspectRatio: "16/9", border: 0, borderRadius: 8 }}
              allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          )}
          {playing.file && playing.item.kind === "audio" && <audio controls src={playing.file} style={{ width: "100%" }} />}
          {playing.file && playing.item.kind === "video" && (
            <video controls src={playing.file} style={{ width: "100%", borderRadius: 8 }} />
          )}
          {playing.file && !["audio", "video"].includes(playing.item.kind) && (
            <p><a href={playing.file} target="_blank" rel="noreferrer">Open file →</a></p>
          )}
          {playing.external && (
            <p><a href={playing.external} target="_blank" rel="noreferrer">Open at the source →</a></p>
          )}
          <button className="btn" onClick={() => setPlaying(null)}>Close player</button>
        </section>
      )}

      <div className="card-grid">
        {visible.map((i) => (
          <article key={i.slug} className="media-card">
            {i.image_url && (
              <span className="media-thumb">
                <img src={i.image_url} alt="" className="media-card-img" />
                <span className="media-play-badge" aria-hidden="true">▶</span>
              </span>
            )}
            <p className="muted">
              {i.kind.replace(/_/g, " ")} · {i.origin === "created" ? "AIK created" : "AIK endorses"}
              {i.access === "members" ? " · members" : ""}
              {i.duration_minutes ? ` · ${i.duration_minutes} min` : ""}
            </p>
            <h2><a href={`/media/${i.slug}`}>{i.title}</a></h2>
            {i.creator && <p className="muted">by {i.creator}</p>}
            <p>{i.description}</p>
            <button className="btn primary" onClick={() => void play(i)}>Watch / listen / read</button>
            {i.origin === "created" && (
              <p className="muted">Enjoying AIK media? <a href="/donate">Support our media team →</a></p>
            )}
          </article>
        ))}
      </div>
      {visible.length === 0 && !error && <p>Nothing here yet for this filter — check back soon, or sign in if this is a members item.</p>}
      {isMember && <p className="muted">You&apos;re signed in — members-only items are included above.</p>}
    </main>
  );
}
