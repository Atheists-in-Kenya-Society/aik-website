import { useMemo, useRef, useState } from "react";

import { api } from "../api/client";
import type { Article } from "../api/types";

/** Minimal, safe markdown-ish renderer for the editor preview.
 *  All input is HTML-escaped first; only http(s) links survive. */
export function renderPreview(markdown: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s: string) =>
    esc(s)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
      .replace(
        /\[([^\]]+)\]\((https?:[^)\s]+)\)/g,
        '<a href="$2" rel="noreferrer" target="_blank">$1</a>',
      );
  const blocks: string[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (list.length) {
      blocks.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join("")}</ul>`);
      list = [];
    }
  };
  for (const raw of markdown.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("### ")) { flushList(); blocks.push(`<h3>${inline(line.slice(4))}</h3>`); }
    else if (line.startsWith("## ")) { flushList(); blocks.push(`<h2>${inline(line.slice(3))}</h2>`); }
    else if (line.startsWith("# ")) { flushList(); blocks.push(`<h1>${inline(line.slice(2))}</h1>`); }
    else if (line.startsWith("> ")) { flushList(); blocks.push(`<blockquote>${inline(line.slice(2))}</blockquote>`); }
    else if (/^---+$/.test(line)) { flushList(); blocks.push("<hr>"); }
    else if (line === "---" || line === "***") { flushList(); blocks.push('<hr class="ab-div" />'); }
    else if (line.startsWith(">")) { flushList(); blocks.push(`<blockquote>${inline(line.replace(/^>\s?/, ""))}</blockquote>`); }
    else if (line.startsWith("- ") || line.startsWith("* ")) { list.push(line.slice(2)); }
    else if (line === "") { flushList(); }
    else { flushList(); blocks.push(`<p>${inline(line)}</p>`); }
  }
  flushList();
  return blocks.join("\n");
}

interface Props {
  initial?: Article | null;
  onSaved?: () => void;
  onDone?: () => void;
}

/**
 * Article/blog editor: title/slug/category/author, formatting toolbar,
 * live preview, cover-image + attachment uploads, and explicit
 * Save draft vs Publish (publishing notifies subscribers server-side).
 */
export default function ArticleEditor({ initial, onSaved, onDone }: Props) {
  const [form, setForm] = useState({
    title: initial?.title ?? "",
    slug: initial?.slug ?? "",
    category: initial?.category ?? "blog",
    author: initial?.author ?? "",
    body: initial?.body ?? "",
    author_bio: initial?.author_bio ?? "",
    appendix: initial?.appendix ?? "",
    references: initial?.references ?? "",
    footnotes: initial?.footnotes ?? "",
    theme_color: initial?.theme_color ?? "navy",
    heading_font: initial?.heading_font ?? "sans",
    body_font: initial?.body_font ?? "sans",
    font_scale: initial?.font_scale ?? "m",
    divider_style: initial?.divider_style ?? "line",
  });
  const [numbered, setNumbered] = useState(Boolean(initial?.numbered_sections));
  const [indent, setIndent] = useState(Boolean(initial?.indent_paragraphs));
  const [published, setPublished] = useState(Boolean(initial?.is_published));
  const [cover, setCover] = useState<File | null>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const preview = useMemo(() => renderPreview(form.body), [form.body]);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function wrap(before: string, after = before) {
    const el = bodyRef.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = form.body.slice(s, e) || "text";
    const next = form.body.slice(0, s) + before + selected + after + form.body.slice(e);
    set("body", next);
    requestAnimationFrame(() => el.focus());
  }
  function prefixLine(prefix: string) {
    const el = bodyRef.current;
    if (!el) return;
    const s = el.selectionStart;
    const lineStart = form.body.lastIndexOf("\n", s - 1) + 1;
    set("body", form.body.slice(0, lineStart) + prefix + form.body.slice(lineStart));
  }
  function insertBlock(text: string) {
    const el = bodyRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const lineStart = form.body.lastIndexOf("\n", start - 1) + 1;
    set("body", form.body.slice(0, lineStart) + text + form.body.slice(lineStart));
    requestAnimationFrame(() => el.focus());
  }

  async function save(asPublished: boolean) {
    setError("");
    setSavedMsg("");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("title", form.title);
      fd.append("slug", form.slug);
      fd.append("category", form.category);
      fd.append("author", form.author);
      fd.append("body", form.body);
      fd.append("is_published", String(asPublished));
      fd.append("author_bio", form.author_bio);
      fd.append("appendix", form.appendix);
      fd.append("references", form.references);
      fd.append("footnotes", form.footnotes);
      fd.append("theme_color", form.theme_color);
      fd.append("heading_font", form.heading_font);
      fd.append("body_font", form.body_font);
      fd.append("font_scale", form.font_scale);
      fd.append("divider_style", form.divider_style);
      fd.append("numbered_sections", String(numbered));
      fd.append("indent_paragraphs", String(indent));
      if (cover) fd.append("cover_image", cover);
      if (attachment) fd.append("attachment", attachment);
      const saved = await api.articleSave(fd, initial?.id);
      setPublished(asPublished);
      setSavedMsg(
        asPublished
          ? `Published: “${saved.title}” is live and subscribers have been notified.`
          : `Draft saved: “${saved.title}” (only staff can see it).`,
      );
      onSaved?.();
      if (!initial) {
        setForm({ title: "", slug: "", category: "blog", author: "", body: "",
          author_bio: "", appendix: "", references: "", footnotes: "",
          theme_color: "navy", heading_font: "sans", body_font: "sans", font_scale: "m", divider_style: "line" });
        setNumbered(false); setIndent(false);
        setCover(null);
        setAttachment(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the article.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-card article-editor">
      <h3>{initial ? `Edit: ${initial.title}` : "New article / blog post"}</h3>
      <div className="editor-grid">
        <div>
          <label>
            Title *
            <input value={form.title} onChange={(e) => set("title", e.target.value)} required />
          </label>
          <label>
            Slug (URL) *
            <input value={form.slug} onChange={(e) => set("slug", e.target.value)} required placeholder="my-article-slug" />
          </label>
          <div className="editor-row">
            <label>
              Category / topic
              <input value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="blog, statements, legal…" />
            </label>
            <label>
              Author
              <input value={form.author} onChange={(e) => set("author", e.target.value)} placeholder="Display name" />
            </label>
          </div>

          <div className="editor-toolbar" role="toolbar" aria-label="Formatting">
            <button type="button" onClick={() => wrap("**", "**")}><strong>B</strong></button>
            <button type="button" onClick={() => wrap("*", "*")}><em>I</em></button>
            <button type="button" onClick={() => prefixLine("## ")}>H2</button>
            <button type="button" onClick={() => prefixLine("### ")}>H3</button>
            <button type="button" onClick={() => prefixLine("- ")}>• List</button>
            <button type="button" onClick={() => prefixLine("> ")}>❝ Quote</button>
            <button type="button" onClick={() => prefixLine(`## ${(form.body.match(/^## /gm) ?? []).length + 1}. `)}>§ Numbered</button>
            <button type="button" onClick={() => {
              const el = bodyRef.current;
              if (!el) return;
              const s = el.selectionStart;
              set("body", form.body.slice(0, s) + "\n\n---\n\n" + form.body.slice(s));
            }}>— Divider</button>
            <button type="button" onClick={() => prefixLine("1. ")}>1. List</button>
            <button type="button" onClick={() => prefixLine("> ")}>❝ Quote</button>
            <button type="button" onClick={() => insertBlock("\n---\n\n")}>Divider</button>
            <button type="button" onClick={() => prefixLine("    ")}>Indent</button>
            <button type="button" onClick={() => wrap("[", "](https://)")}>Link</button>
          </div>
          <label>
            Body *
            <textarea
              ref={bodyRef}
              rows={14}
              value={form.body}
              onChange={(e) => set("body", e.target.value)}
              required
              placeholder={"Write here…\n\n## A heading\n\n- A point\n\nSome **bold** text."}
            />
          </label>

          <details className="editor-reference-fields">
            <summary>Appendix, references &amp; footnotes</summary>
            <p className="muted">Add structured sections to the article body, then edit their text in place.</p>
            <div className="cta-row">
              <button type="button" className="btn small" onClick={() => insertBlock("\n\n## Appendix\n\n")}>Appendix</button>
              <button type="button" className="btn small" onClick={() => insertBlock("\n\n## References\n\n1. ")}>References</button>
              <button type="button" className="btn small" onClick={() => insertBlock("\n\n## Footnotes\n\n1. ")}>Footnotes</button>
            </div>
          </details>

          <div className="editor-design">
            <h4>Design &amp; structure</h4>
            <div className="editor-row">
              <label>Theme colour
                <select value={form.theme_color} onChange={(e) => set("theme_color", e.target.value)}>
                  <option value="navy">AIK Navy</option><option value="orange">AIK Orange</option>
                  <option value="sepia">Sepia</option><option value="slate">Slate</option>
                </select>
              </label>
              <label>Font size
                <select value={form.font_scale} onChange={(e) => set("font_scale", e.target.value)}>
                  <option value="s">Small</option><option value="m">Medium</option><option value="l">Large</option>
                </select>
              </label>
            </div>
            <div className="editor-row">
              <label>Heading font
                <select value={form.heading_font} onChange={(e) => set("heading_font", e.target.value)}>
                  <option value="sans">Sans-serif</option><option value="serif">Serif</option>
                </select>
              </label>
              <label>Body font
                <select value={form.body_font} onChange={(e) => set("body_font", e.target.value)}>
                  <option value="sans">Sans-serif</option><option value="serif">Serif</option><option value="mono">Monospace</option>
                </select>
              </label>
            </div>
            <label>Section divider
              <select value={form.divider_style} onChange={(e) => set("divider_style", e.target.value)}>
                <option value="line">Rule line</option><option value="orange">Orange accent</option>
                <option value="dots">Dots</option><option value="none">No divider</option>
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} />
              Auto-number ## sections (1. 2. 3.…)
            </label>
            <label className="check">
              <input type="checkbox" checked={indent} onChange={(e) => setIndent(e.target.checked)} />
              Indent paragraphs (first line)
            </label>
            <label>Author bio (shown under the article)
              <textarea rows={2} value={form.author_bio} onChange={(e) => set("author_bio", e.target.value)} />
            </label>
            <label>Appendix
              <textarea rows={4} value={form.appendix} onChange={(e) => set("appendix", e.target.value)} placeholder="Supplementary material rendered after the main body…" />
            </label>
            <label>References (one per line)
              <textarea rows={3} value={form.references} onChange={(e) => set("references", e.target.value)} placeholder="Constitution of Kenya, Article 32&#10;Humanists International (2024)…" />
            </label>
            <label>Footnotes (one per line)
              <textarea rows={3} value={form.footnotes} onChange={(e) => set("footnotes", e.target.value)} />
            </label>
          </div>

          <label>
            Cover image
            <input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
            {cover ? <span className="muted">Selected: {cover.name}</span> : null}
          </label>
          <label>
            Attachment (PDF/document/audio…)
            <input type="file" onChange={(e) => setAttachment(e.target.files?.[0] ?? null)} />
            {attachment ? <span className="muted">Selected: {attachment.name}</span> : null}
          </label>

          {error && <p className="error">{error}</p>}
          {savedMsg && <p className="status">{savedMsg}</p>}
          <div className="cta-row">
            <button type="button" className="btn" disabled={busy} onClick={() => void save(false)}>
              Save draft
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void save(true)}>
              {published ? "Save changes (published)" : "Publish article"}
            </button>
            {onDone && (
              <button type="button" className="btn" onClick={onDone}>
                Done editing
              </button>
            )}
          </div>
        </div>

        <div>
          <h4>Live preview</h4>
          <div className="editor-preview prose" dangerouslySetInnerHTML={{ __html: preview || "<p><em>Nothing to preview yet…</em></p>" }} />
        </div>
      </div>
    </div>
  );
}
