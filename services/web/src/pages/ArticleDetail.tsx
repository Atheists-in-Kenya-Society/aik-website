import { useEffect, useState } from "react";

import ArticleBody, { stripBodyText } from "../components/ArticleBody";
import { api } from "../api/client";
import type { Article } from "../api/types";
import { getDeviceId, track } from "../tracking/tracker";

function initials(name: string): string {
  return name.split(/[\s,]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "AIK";
}

export default function ArticleDetail() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setProgress(max > 0 ? Math.min(100, (100 * el.scrollTop) / max) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const slug = window.location.pathname.replace(/^\/news\//, "").replace(/\/$/, "");
  const [article, setArticle] = useState<Article | null>(null);
  const [error, setError] = useState("");
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [comments, setComments] = useState<Record<string, unknown>[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [related, setRelated] = useState<Article[]>([]);

  useEffect(() => {
    api.getArticle(slug)
      .then(async (a) => {
        setArticle(a);
        setLikeCount(a.like_count ?? 0);
        const likedKey = `aik_liked_${a.slug}`;
        setLiked(localStorage.getItem(likedKey) === "1");
        try { setComments(await api.listComments(slug)); } catch { setComments([]); }
        try {
          const list = await api.listArticles();
          setRelated(list.results.filter((x) => x.slug !== a.slug && x.category === a.category).slice(0, 3));
        } catch { setRelated([]); }
      })
      .catch(() => setError("This article could not be found — it may have been moved."));
  }, [slug]);

  async function toggleLike() {
    if (!article) return;
    try {
      const res = await api.likeArticle(article.slug, getDeviceId());
      setLiked(res.liked);
      setLikeCount(res.count);
      localStorage.setItem(`aik_liked_${article.slug}`, res.liked ? "1" : "0");
      track("media_click", { slug: article.slug });
    } catch { /* keep optimistic UI simple: ignore failures */ }
  }

  async function share() {
    const url = window.location.href;
    const data = { title: article?.title ?? "AIK article", url };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* user cancelled */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createComment(slug, { author_name: name, email, body, parent: replyTo });
      setBody("");
      setReplyTo(null);
      setComments(await api.listComments(slug));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post your comment.");
    }
  }

  if (error && !article) return <main className="narrow"><p className="error">{error}</p><p><a href="/news">← Back to news</a></p></main>;
  if (!article) return <main className="narrow"><p className="muted">Loading article…</p></main>;

  const pageUrl = window.location.href;
  const authors = (article.author ?? "").split(",").map((a) => a.trim()).filter(Boolean);
  const enc = encodeURIComponent(pageUrl);
  const encTitle = encodeURIComponent(article.title);

  const readMins = Math.max(1, Math.ceil(stripBodyText(article).split(/\s+/).filter(Boolean).length / 200));
  return (
    <main className="wide-page article-detail-page">
      <div className="read-progress" style={{ width: `${progress}%` }} aria-hidden="true" />
      <p><a href="/news">← All news &amp; blog</a></p>
      <p className="muted">{article.category} · {article.published_at ? new Date(article.published_at).toLocaleDateString() : ""} · {readMins} min read · {article.views_count ?? 0} views</p>
      <h1 className="article-detail-title">{article.title}</h1>
      {article.subtitle && <p className="article-subtitle">{article.subtitle}</p>}
      {authors.length > 0 && (
        <div className="article-byline">
          {authors.map((a) => (
            <span key={a} className="author-chip"><span className="author-avatar">{initials(a)}</span>{a}</span>
          ))}
        </div>
      )}

      <ArticleBody article={article} />

      <div className="article-actions" aria-label="Article actions">
        <button type="button" className={liked ? "btn primary small" : "btn small"} onClick={() => void toggleLike()}>
          {liked ? "♥ Liked" : "♡ Like"} ({likeCount})
        </button>
        <button type="button" className="btn small" onClick={() => void share()}>
          {copied ? "Link copied ✓" : "Share"}
        </button>
        <a className="btn small" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encTitle}%20${enc}`}>WhatsApp</a>
        <a className="btn small" target="_blank" rel="noreferrer" href={`https://twitter.com/intent/tweet?text=${encTitle}&url=${enc}`}>X</a>
        <a className="btn small" target="_blank" rel="noreferrer" href={`https://www.facebook.com/sharer/sharer.php?u=${enc}`}>Facebook</a>
        <a className="btn small" target="_blank" rel="noreferrer" href={`https://t.me/share/url?url=${enc}&text=${encTitle}`}>Telegram</a>
      </div>

      <section className="comments-section">
        <h2>Comments ({comments.length})</h2>
        {comments.length === 0 && <p className="muted">No comments yet — be the first to join the discussion.</p>}
        {comments.map((c) => (
          <div key={String(c.id)} className="comment-card">
            <strong>{String(c.author_name)}</strong>
            <p>{String(c.body)}</p>
            <small className="muted">{c.created_at ? new Date(String(c.created_at)).toLocaleString() : ""}</small>{" "}
            <button type="button" className="linklike" onClick={() => setReplyTo(Number(c.id))}>Reply</button>
            {Array.isArray(c.replies) && (c.replies as Record<string, unknown>[]).map((r) => (
              <div key={String(r.id)} className="comment-card comment-reply">
                <strong>{String(r.author_name)}</strong>
                <p>{String(r.body)}</p>
              </div>
            ))}
          </div>
        ))}

        <form onSubmit={submitComment} className="form-card comment-form">
          <h3>{replyTo ? "Reply to comment" : "Leave a comment"}</h3>
          {replyTo && <button type="button" className="linklike" onClick={() => setReplyTo(null)}>Cancel reply</button>}
          <label>Your name *<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
          <label>Email (not published)<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Comment *<textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} required /></label>
          <button type="submit" className="btn primary">Post comment</button>
        </form>
      </section>

      {related.length > 0 && (
        <section>
          <h2>More like this</h2>
          <div className="card-grid">
            {related.map((r) => (
              <article key={r.slug}>
                <h3><a href={`/news/${r.slug}`}>{r.title}</a></h3>
                <p className="muted">{r.category}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
