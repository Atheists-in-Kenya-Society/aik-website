import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { MediaItem } from "../api/types";

export default function MediaDetail() {
  const slug = window.location.pathname.replace(/^\/media\//, "").replace(/\/$/, "");
  const [item, setItem] = useState<MediaItem | null>(null);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState<{ embed?: string | null; external?: string | null; file?: string | null } | null>(null);
  const [related, setRelated] = useState<MediaItem[]>([]);

  useEffect(() => {
    api.getMediaItem(slug)
      .then(async (m) => {
        setItem(m);
        const list = await api.listMedia().catch(() => null);
        if (list) setRelated(list.results.filter((x) => x.slug !== m.slug && x.kind === m.kind).slice(0, 3));
      })
      .catch(() => setError("This media item could not be found — it may be members-only. Sign in via My AIK."));
  }, [slug]);

  if (error) return <main className="narrow"><p className="error">{error}</p><p><a href="/media">← Media library</a></p></main>;
  if (!item) return <main className="narrow"><p className="muted">Loading…</p></main>;

  async function play() {
    try {
      const res = await api.mediaPlay(item!.slug);
      setPlaying({ embed: res.embed_url, external: res.external_url, file: res.file_url });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this item.");
    }
  }

  return (
    <main>
      <p><a href="/media">← Media library</a></p>
      <p className="muted">
        {item.kind.replace(/_/g, " ")} · {item.origin === "created" ? "AIK created" : "AIK endorses"}
        {item.access === "members" ? " · members" : ""} · {item.plays_count} plays
      </p>
      <h1>{item.title}</h1>
      {item.creator && <p className="muted">by {item.creator}</p>}
      {item.image_url && <img src={item.image_url} alt="" style={{ width: "100%", maxHeight: 420, objectFit: "cover", borderRadius: 14 }} />}

      {playing ? (
        <section className="player-box">
          {playing.embed && (
            <iframe src={playing.embed} title={item.title} style={{ width: "100%", aspectRatio: "16/9", border: 0, borderRadius: 12 }}
              allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          )}
          {playing.file && item.kind === "audio" && <audio controls src={playing.file} style={{ width: "100%" }} />}
          {playing.file && item.kind === "video" && <video controls src={playing.file} style={{ width: "100%", borderRadius: 12 }} />}
          {playing.file && !["audio", "video"].includes(item.kind) && (
            <p><a className="btn" href={playing.file} target="_blank" rel="noreferrer">Open file →</a></p>
          )}
          {playing.external && <p><a className="btn" href={playing.external} target="_blank" rel="noreferrer">Open at the source →</a></p>}
        </section>
      ) : (
        <button type="button" className="btn primary" onClick={() => void play()}>▶ Watch / listen / open</button>
      )}

      {item.description && <p style={{ marginTop: "1.2rem" }}>{item.description}</p>}
      {item.transcript && (
        <section className="form-card">
          <h2>Transcript</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{item.transcript}</p>
        </section>
      )}
      {item.origin === "created" && (
        <p className="notice">Enjoying AIK media? <a href="/donate">Support our media team →</a></p>
      )}

      {related.length > 0 && (
        <section>
          <h2>More {item.kind.replace(/_/g, " ")}s</h2>
          <div className="card-grid">
            {related.map((r) => (
              <article key={r.slug}>
                <h3><a href={`/media/${r.slug}`}>{r.title}</a></h3>
                <p className="muted">{r.creator || r.origin}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
