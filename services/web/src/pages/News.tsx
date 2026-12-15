import { useEffect, useState } from "react";

import { api } from "../api/client";
import { track } from "../tracking/tracker";
import ArticleBody from "../components/ArticleBody";
import type { Article } from "../api/types";

const TOPICS = ["statements", "events", "legal", "blog", "petitions", "media", "fundraising"] as const;

export default function News() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [email, setEmail] = useState("");
  const [topics, setTopics] = useState<string[]>(["blog", "events"]);
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    api
      .listArticles()
      .then((r) => setArticles(r.results))
      .catch(() => setError("Could not load articles right now."));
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
    <main>
      <h1>News, statements &amp; weekly blog</h1>
      <form onSubmit={subscribe} className="form-card">
        <h2>Get notified of new posts</h2>
        <label>
          Email *
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <fieldset>
          <legend>Topics</legend>
          {TOPICS.map((t) => (
            <label className="check" key={t}>
              <input
                type="checkbox"
                checked={topics.includes(t)}
                onChange={(e) =>
                  setTopics(e.target.checked ? [...topics, t] : topics.filter((x) => x !== t))
                }
              />
              {t}
            </label>
          ))}
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={smsOptIn} onChange={(e) => setSmsOptIn(e.target.checked)} />
          Also send me SMS alerts
        </label>
        {message && <p className="status">{message}</p>}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn primary">
          Subscribe
        </button>
      </form>

      <div className="card-grid">
        {articles.map((a) => (
          <article key={a.id}>
            <p className="muted">
              {a.category}
              {a.published_at ? ` · ${new Date(a.published_at).toLocaleDateString()}` : ""}
            </p>
            <h2>{a.title}</h2>
            {expanded === a.id ? (
              <ArticleBody article={a} />
            ) : (
              <p>{a.body.slice(0, 220)}{a.body.length > 220 ? "…" : ""}</p>
            )}
            <button type="button" className="linklike" onClick={() => setExpanded(expanded === a.id ? null : a.id)}>
              {expanded === a.id ? "Show less" : "Read more →"}
            </button>
          </article>
        ))}
      </div>
      {articles.length === 0 && !error && <p>No published articles yet.</p>}
    </main>
  );
}
