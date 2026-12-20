import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";
import { SkeletonGrid } from "../components/Skeleton";

import { api } from "../api/client";
import { stripBodyText } from "../components/ArticleBody";
import type { Article } from "../api/types";
import { track } from "../tracking/tracker";

const TOPICS = ["statements", "events", "legal", "blog", "petitions", "media", "fundraising"] as const;

export default function News() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [email, setEmail] = useState("");
  const [topics, setTopics] = useState<string[]>(["blog", "events"]);
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .listArticles()
      .then((r) => setArticles(r.results))
      .catch(() => setError("Could not load articles right now."))
      .finally(() => setLoading(false));
  }, []);

  async function subscribe(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setError("");
    track("newsletter_subscribe");
    try {
      const res = await api.subscribe({ email, topics, sms_opt_in: smsOptIn });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Subscription failed.");
    }
  }

  return (
    <main className="list-page">
      <h1>News, statements &amp; weekly blog</h1>
      <CmsSections pageKey="news" />

      <form onSubmit={subscribe} className="subscribe-widget form-card">
        <div>
          <strong>Get AIK updates by email</strong>
          <p className="muted">Statements, events, petitions and the weekly blog — no spam, unsubscribe anytime.</p>
        </div>
        <div className="subscribe-row">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="you@example.com"
            aria-label="Email address"
          />
          <button type="submit" className="btn primary">Subscribe</button>
          <button
            type="button"
            className="btn small"
            aria-expanded={showOptions}
            onClick={() => setShowOptions(!showOptions)}
          >
            Topics: {topics.length} {showOptions ? "▲" : "▾"}
          </button>
        </div>
        {showOptions && (
          <div className="subscribe-options">
            <div className="subscribe-topics">
              {TOPICS.map((t) => (
                <label key={t} className="check">
                  <input
                    type="checkbox"
                    checked={topics.includes(t)}
                    onChange={(e) => setTopics(e.target.checked ? [...topics, t] : topics.filter((x) => x !== t))}
                  />
                  {t}
                </label>
              ))}
            </div>
            <label className="check">
              <input type="checkbox" checked={smsOptIn} onChange={(e) => setSmsOptIn(e.target.checked)} />
              Also send me SMS alerts
            </label>
          </div>
        )}
        {message && <p className="status">{message}</p>}
        {error && <p className="error">{error}</p>}
      </form>

      {error && articles.length === 0 && <p className="error">{error}</p>}
      {loading && <SkeletonGrid cards={6} />}
      <div className="card-grid" hidden={loading}>
        {articles.map((a) => {
          const excerpt = stripBodyText(a);
          const cover = a.cover_image || a.attachment;
          return (
            <article key={a.id} className="article-card">
              <a className="article-card-link" href={`/news/${a.slug}`} aria-label={`Read: ${a.title}`}>
                {cover && <img src={cover} alt="" className="article-card-img" loading="lazy" decoding="async" />}
                <p className="article-card-kicker muted">
                  {a.category}
                  {a.published_at ? ` · ${new Date(a.published_at).toLocaleDateString()}` : ""}
                  {a.author ? ` · ${a.author}` : ""}
                </p>
                <h2>{a.title}</h2>
                {a.subtitle && <p className="article-card-subtitle">{a.subtitle}</p>}
                <p className="article-card-excerpt">{excerpt.slice(0, 190)}{excerpt.length > 190 ? "…" : ""}</p>
                <p className="article-card-meta">
                  ♥ {a.like_count ?? 0} likes · {a.comment_count ?? 0} comments
                </p>
                <span className="linklike">Read article →</span>
              </a>
            </article>
          );
        })}
      </div>
      {!loading && articles.length === 0 && !error && <p>No published articles yet.</p>}
    </main>
  );
}
