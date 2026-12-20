import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";
import { SkeletonGrid } from "../components/Skeleton";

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
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState<{ item: MediaItem; embed: string | null; external: string | null; file: string | null } | null>(null);
  const isMember = Boolean(getToken());

  useEffect(() => {
    api
      .listMedia()
      .then((r) => setItems(r.results))
      .catch(() => setError("Could not load the library right now."))
      .finally(() => setLoading(false));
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
    <main className="list-page">
      <h1>Media library</h1>
      <CmsSections pageKey="media" />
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

      <p>
        Books, podcasts, playlists, masterclasses, courses, conference recordings, programmes and
        articles — created by AIK or endorsed by us. Members-only items need a{" "}
        <a href="/portal">member sign-in</a>.
      </p>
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

      {loading && <SkeletonGrid cards={6} />}
      <div className="card-grid" hidden={loading}>
        {visible.map((i) => (
          <article key={i.slug} className="media-card">
            <span className="media-thumb">
              {i.image_url ? (
                <img src={i.image_url} alt="" className="media-card-img" loading="lazy" decoding="async" />
              ) : (
                <span className="media-thumb-placeholder" aria-hidden="true">{i.kind.replace(/_/g, " ").slice(0, 1).toUpperCase()}</span>
              )}
              <span className="media-kind-badge">{i.kind.replace(/_/g, " ")}</span>
              {i.access === "members" && <span className="media-members-badge">Members</span>}
              <span className="media-play-badge" aria-hidden="true">▶</span>
            </span>
            <div className="media-card-body">
              <h2 className="media-card-title"><a href={`/media/${i.slug}`}>{i.title}</a></h2>
              <p className="muted media-card-meta">
                {i.creator ? `by ${i.creator} · ` : ""}
                {i.origin === "created" ? "AIK created" : "AIK endorses"}
                {i.duration_minutes ? ` · ${i.duration_minutes} min` : ""}
              </p>
              <p className="media-card-desc">{i.description}</p>
              <button type="button" className="btn primary media-card-cta" onClick={() => void play(i)}>▶ Watch / listen / read</button>
              {i.origin === "created" && (
                <p className="muted media-card-support">Enjoying AIK media? <a href="/donate">Support our media team →</a></p>
              )}
            </div>
          </article>
        ))}
      </div>
      {!loading && visible.length === 0 && !error && <p>Nothing here yet for this filter — check back soon, or sign in if this is a members item.</p>}
      {isMember && <p className="muted">You&apos;re signed in — members-only items are included above.</p>}
    </main>
  );
}
