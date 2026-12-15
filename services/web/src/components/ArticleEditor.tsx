import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";

import { api } from "../api/client";
import type { Article } from "../api/types";
import ArticleBody, { renderArticleHtml } from "./ArticleBody";

interface Props {
  initial?: Article | null;
  onSaved?: () => void;
  onDone?: () => void;
  /** Staff-name suggestions for the author chips. */
  authorSuggestions?: string[];
}

const SAVE_STATES = ["Saved", "Saving…", "Unsaved changes"] as const;

/**
 * Substack-style WYSIWYG editor (TipTap): sticky formatting toolbar,
 * centred writing canvas (title / subtitle / author chips / body) that
 * renders *exactly* like the public article, autosave-to-draft, and a
 * Continue step with design + structure settings before publishing.
 */
export default function ArticleEditor({ initial, onSaved, onDone, authorSuggestions = [] }: Props) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? "");
  const [category, setCategory] = useState(initial?.category ?? "blog");
  const [authors, setAuthors] = useState<string[]>(
    (initial?.author ?? "").split(",").map((a) => a.trim()).filter(Boolean),
  );
  const [authorInput, setAuthorInput] = useState("");
  const [authorBio, setAuthorBio] = useState(initial?.author_bio ?? "");
  const [appendix, setAppendix] = useState(initial?.appendix ?? "");
  const [references, setReferences] = useState(initial?.references ?? "");
  const [footnotes, setFootnotes] = useState(initial?.footnotes ?? "");
  const [themeColor, setThemeColor] = useState(initial?.theme_color ?? "navy");
  const [headingFont, setHeadingFont] = useState(initial?.heading_font ?? "sans");
  const [bodyFont, setBodyFont] = useState(initial?.body_font ?? "sans");
  const [fontScale, setFontScale] = useState(initial?.font_scale ?? "m");
  const [dividerStyle, setDividerStyle] = useState(initial?.divider_style ?? "line");
  const [numbered, setNumbered] = useState(Boolean(initial?.numbered_sections));
  const [indent, setIndent] = useState(Boolean(initial?.indent_paragraphs));
  const [published, setPublished] = useState(Boolean(initial?.is_published));
  const [cover, setCover] = useState<File | null>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [savedId, setSavedId] = useState<number | undefined>(initial?.id);
  const [saveState, setSaveState] = useState<(typeof SAVE_STATES)[number]>("Saved");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"edit" | "preview" | "settings">("edit");
  const [wordCount, setWordCount] = useState(0);
  const [slashOpen, setSlashOpen] = useState(false);
  const autosaveTimer = useRef<number | undefined>(undefined);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [bubble, setBubble] = useState<{ x: number; y: number } | null>(null);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Link.configure({ openOnClick: false, autolink: true }),
      Image.configure({ inline: false }),
      TextStyle,
      Color,
      Highlight,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
    ],
    content: initial?.body_html || initial?.body || "",
    editorProps: {
      attributes: { class: "tiptap-canvas", "aria-label": "Article body" },
      handlePaste: (_view, event) => {
        const file = event.clipboardData?.files?.[0];
        if (file && file.type.startsWith("image/")) { void onImageFile(file); return true; }
        return false;
      },
      handleDrop: (_view, event) => {
        const file = (event as DragEvent).dataTransfer?.files?.[0];
        if (file && file.type.startsWith("image/")) { void onImageFile(file); return true; }
        return false;
      },
    },
    onSelectionUpdate({ editor: ed }) {
      const { from, to, empty } = ed.state.selection;
      if (empty) { setBubble(null); return; }
      try {
        const start = ed.view.coordsAtPos(from);
        setBubble({ x: Math.max(8, Math.min(window.innerWidth - 280, start.left)), y: Math.max(8, start.top - 52) });
      } catch { setBubble(null); }
    },
    onUpdate: ({ editor: ed }) => {
      const words = ed.getText().trim().split(/\s+/).filter(Boolean).length;
      setWordCount(words);
      const { $from } = ed.state.selection;
      const before = $from.parent.textBetween(0, $from.parentOffset);
      setSlashOpen(before === "/");
      setSaveState("Unsaved changes");
      window.clearTimeout(autosaveTimer.current);
      autosaveTimer.current = window.setTimeout(() => void saveDraft(true), 3000);
    },
  });

  useEffect(() => {
    if (editor) setWordCount(editor.getText().trim().split(/\s+/).filter(Boolean).length);
  }, [editor]);

  // Legacy markdown bodies: convert once into the editor on first mount.
  useEffect(() => {
    if (!editor || !initial) return;
    const hasHtml = Boolean(initial.body_html) || (initial.body ?? "").includes("<");
    if (!hasHtml && initial.body) {
      editor.commands.setContent(renderArticleHtml({ ...initial, body_html: "" } as Article));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  function slugifyTitle(t: string) {
    if (!initial) setSlug(t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80));
  }

  async function saveDraft(silent = false): Promise<Article | null> {
    if (!title.trim() || !slug.trim() || !editor) return null;
    if (!silent) setBusy(true);
    setError("");
    setSaveState("Saving…");
    try {
      const fd = new FormData();
      fd.append("title", title);
      fd.append("slug", slug);
      fd.append("subtitle", subtitle);
      fd.append("category", category);
      fd.append("author", authors.join(", "));
      fd.append("author_bio", authorBio);
      fd.append("appendix", appendix);
      fd.append("references", references);
      fd.append("footnotes", footnotes);
      fd.append("theme_color", themeColor);
      fd.append("heading_font", headingFont);
      fd.append("body_font", bodyFont);
      fd.append("font_scale", fontScale);
      fd.append("divider_style", dividerStyle);
      fd.append("numbered_sections", String(numbered));
      fd.append("indent_paragraphs", String(indent));
      fd.append("is_published", String(published));
      fd.append("body", editor.getHTML());
      fd.append("body_html", editor.getHTML());
      if (cover) fd.append("cover_image", cover);
      if (attachment) fd.append("attachment", attachment);
      const saved = await api.articleSave(fd, savedId);
      setSavedId(saved.id);
      setSaveState("Saved");
      onSaved?.();
      return saved;
    } catch (err) {
      setSaveState("Unsaved changes");
      if (!silent) setError(err instanceof Error ? err.message : "Could not save.");
      return null;
    } finally {
      if (!silent) setBusy(false);
    }
  }

  async function publish() {
    setPublished(true);
    const wasPublished = published;
    setPublished(true);
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("title", title);
      fd.append("slug", slug);
      fd.append("subtitle", subtitle);
      fd.append("category", category);
      fd.append("author", authors.join(", "));
      fd.append("author_bio", authorBio);
      fd.append("appendix", appendix);
      fd.append("references", references);
      fd.append("footnotes", footnotes);
      fd.append("theme_color", themeColor);
      fd.append("heading_font", headingFont);
      fd.append("body_font", bodyFont);
      fd.append("font_scale", fontScale);
      fd.append("divider_style", dividerStyle);
      fd.append("numbered_sections", String(numbered));
      fd.append("indent_paragraphs", String(indent));
      fd.append("is_published", "true");
      fd.append("body", editor?.getHTML() ?? "");
      fd.append("body_html", editor?.getHTML() ?? "");
      if (cover) fd.append("cover_image", cover);
      if (attachment) fd.append("attachment", attachment);
      const saved = await api.articleSave(fd, savedId);
      setSavedId(saved.id);
      setSaveState("Saved");
      onSaved?.();
      void wasPublished;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish.");
    } finally {
      setBusy(false);
    }
  }

  function insertLink() {
    const url = window.prompt("Link URL (https://…)");
    if (url) editor?.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  async function onImageFile(file: File) {
    // Prefer Cloudinary when configured; otherwise insert as a hosted cover-style upload is not
    // available pre-save, so fall back to a temporary object URL preview prompt is avoided:
    // we upload via the media cloudinary signature when possible.
    try {
      const sig = await api.cloudinarySignature();
      if (sig.configured && sig.upload_url) {
        const form = new FormData();
        form.append("file", file);
        form.append("api_key", sig.api_key ?? "");
        form.append("timestamp", String(sig.timestamp ?? ""));
        form.append("signature", sig.signature ?? "");
        if (sig.folder) form.append("folder", sig.folder);
        const res = await fetch(sig.upload_url, { method: "POST", body: form });
        const body = (await res.json()) as { secure_url?: string };
        if (body.secure_url) {
          editor?.chain().focus().setImage({ src: body.secure_url }).run();
          return;
        }
      }
      throw new Error("cloudinary unavailable");
    } catch {
      setError("Image uploads need Cloudinary configured (or paste an image URL with the link tool). The file was not inserted.");
    }
  }

  const previewArticle: Article = {
    id: savedId ?? 0,
    title,
    slug,
    subtitle,
    body: editor?.getHTML() ?? "",
    body_html: editor?.getHTML() ?? "",
    category,
    author: authors.join(", "),
    author_bio: authorBio,
    appendix,
    references,
    footnotes,
    theme_color: themeColor,
    heading_font: headingFont,
    body_font: bodyFont,
    font_scale: fontScale,
    divider_style: dividerStyle,
    numbered_sections: numbered,
    indent_paragraphs: indent,
    is_published: published,
    published_at: initial?.published_at ?? null,
  };

  const t = (active: boolean) => (active ? "tool active" : "tool");

  return (
    <div className="editor-shell form-card">
      <div className="editor-topbar">
        <span className={`save-state ${saveState === "Saved" ? "saved" : ""}`}>
          <span className="save-dot" /> {saveState}
        </span>
        <span className="muted">{initial ? "Editing article" : "New article"} · {wordCount} words · {Math.max(1, Math.ceil(wordCount / 200))} min read</span>
        <span className="editor-top-actions">
          <button type="button" className="btn small" onClick={() => setMode(mode === "preview" ? "edit" : "preview")}>
            {mode === "preview" ? "Back to editing" : "Preview"}
          </button>
          <button
            type="button"
            className="btn small primary"
            onClick={() => setMode(mode === "settings" ? "edit" : "settings")}
          >
            {mode === "settings" ? "Back to writing" : "Continue"}
          </button>
        </span>
      </div>

      {mode === "preview" ? (
        <div className="editor-preview-full">
          <ArticleBody article={previewArticle} />
          <div className="cta-row">
            <button type="button" className="btn" onClick={() => setMode("edit")}>Back to editing</button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void publish()}>
              {busy ? "Publishing…" : published ? "Save changes (published)" : "Publish article"}
            </button>
          </div>
        </div>
      ) : mode === "settings" ? (
        <div className="editor-settings">
          <h3>Design, structure &amp; publish</h3>
          <div className="editor-row">
            <label>Slug (URL) *<input value={slug} onChange={(e) => setSlug(e.target.value)} required /></label>
            <label>Category / topic<input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
          </div>
          <div className="editor-row">
            <label>Theme colour
              <select value={themeColor} onChange={(e) => setThemeColor(e.target.value)}>
                <option value="navy">AIK Navy</option><option value="orange">AIK Orange</option>
                <option value="sepia">Sepia</option><option value="slate">Slate</option>
              </select>
            </label>
            <label>Font size
              <select value={fontScale} onChange={(e) => setFontScale(e.target.value)}>
                <option value="s">Small</option><option value="m">Medium</option><option value="l">Large</option>
              </select>
            </label>
          </div>
          <div className="editor-row">
            <label>Heading font
              <select value={headingFont} onChange={(e) => setHeadingFont(e.target.value)}>
                <option value="sans">Sans-serif</option><option value="serif">Serif</option>
              </select>
            </label>
            <label>Body font
              <select value={bodyFont} onChange={(e) => setBodyFont(e.target.value)}>
                <option value="sans">Sans-serif</option><option value="serif">Serif</option><option value="mono">Monospace</option>
              </select>
            </label>
          </div>
          <label>Section divider
            <select value={dividerStyle} onChange={(e) => setDividerStyle(e.target.value)}>
              <option value="line">Rule line</option><option value="orange">Orange accent</option>
              <option value="dots">Dots</option><option value="none">No divider</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} /> Auto-number ## sections (1. 2. 3.…)</label>
          <label className="check"><input type="checkbox" checked={indent} onChange={(e) => setIndent(e.target.checked)} /> Indent paragraphs (first line)</label>
          <label>Cover image
            <input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
            <small className="muted">Shown at the top of the article and in listings. JPG/PNG/WebP recommended.</small>
          </label>
          <label>Attachment (PDF, Word, PowerPoint…)
            <input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,audio/*,video/*,image/*" onChange={(e) => setAttachment(e.target.files?.[0] ?? null)} />
            <small className="muted">Readers can download it from the article page. PDFs and Office documents open in their browser/app; audio/video stream inline where browsers support it. Uploads go to Cloudinary when configured, otherwise to AIK storage.</small>
          </label>
          <label>Author bio<textarea rows={2} value={authorBio} onChange={(e) => setAuthorBio(e.target.value)} /></label>
          <label>Appendix<textarea rows={4} value={appendix} onChange={(e) => setAppendix(e.target.value)} /></label>
          <label>References (one per line)<textarea rows={3} value={references} onChange={(e) => setReferences(e.target.value)} /></label>
          <label>Footnotes (one per line)<textarea rows={3} value={footnotes} onChange={(e) => setFootnotes(e.target.value)} /></label>
          {error && <p className="error">{error}</p>}
          <div className="cta-row">
            <button type="button" className="btn" disabled={busy} onClick={() => void saveDraft()}>Save draft</button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void publish()}>
              {busy ? "Publishing…" : published ? "Save changes (published)" : "Publish article"}
            </button>
            {onDone && <button type="button" className="btn" onClick={onDone}>Done editing</button>}
          </div>
        </div>
      ) : (
        <>
          <div className="editor-toolbar sticky" role="toolbar" aria-label="Formatting">
            <button type="button" className="tool" disabled={!editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()} title="Undo">↶</button>
            <button type="button" className="tool" disabled={!editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()} title="Redo">↷</button>
            <select
              aria-label="Style"
              value={editor?.isActive("heading", { level: 2 }) ? "h2" : editor?.isActive("heading", { level: 3 }) ? "h3" : "p"}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "p") editor?.chain().focus().setParagraph().run();
                else editor?.chain().focus().toggleHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run();
              }}
            >
              <option value="p">Text</option><option value="h1">Heading 1</option>
              <option value="h2">Heading 2</option><option value="h3">Heading 3</option>
            </select>
            <button type="button" className={t(Boolean(editor?.isActive("bold")))} onClick={() => editor?.chain().focus().toggleBold().run()}><strong>B</strong></button>
            <button type="button" className={t(Boolean(editor?.isActive("italic")))} onClick={() => editor?.chain().focus().toggleItalic().run()}><em>I</em></button>
            <button type="button" className={t(Boolean(editor?.isActive("strike")))} onClick={() => editor?.chain().focus().toggleStrike().run()}><s>S</s></button>
            <button type="button" className={t(Boolean(editor?.isActive("code")))} onClick={() => editor?.chain().focus().toggleCode().run()}>{"</>"}</button>
            <button type="button" className={t(Boolean(editor?.isActive("highlight")))} title="Highlight" onClick={() => editor?.chain().focus().toggleHighlight().run()}>🖍</button>
            <button type="button" className={t(Boolean(editor?.isActive("blockquote")))} title="Quote" onClick={() => editor?.chain().focus().toggleBlockquote().run()}>❝</button>
            <label className="tool-color" title="Text colour">
              <span>A</span>
              <input type="color" defaultValue="#1a114b" onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()} />
            </label>
            <button type="button" className="tool" title="Link" onClick={insertLink}>🔗</button>
            <button type="button" className="tool" title="Insert audio by URL" onClick={() => {
              const url = window.prompt("Audio URL (mp3/ogg…)");
              if (url) editor?.chain().focus().insertContent(`<audio controls src="${url}">Your browser does not support audio.</audio><p></p>`).run();
            }}>♪</button>
            <button type="button" className="tool" title="Insert call-to-action button" onClick={() => {
              const label = window.prompt("Button label", "Join AIK");
              const url = window.prompt("Button link URL", "/join");
              if (label && url) editor?.chain().focus().insertContent(`<p><a class="cta-button" href="${url}">${label}</a></p><p></p>`).run();
            }}>▣</button>
            <select aria-label="Insert template" defaultValue="" onChange={(e) => {
              const v = e.target.value;
              if (!v || !editor) return;
              const snippets: Record<string, string> = {
                points: "<h2>Key points</h2><ul><li>First point</li><li>Second point</li><li>Third point</li></ul>",
                quote: "<blockquote><p>Quote worth remembering.</p></blockquote><hr /><p></p>",
                section: "<h2>Section heading</h2><p>Start writing this section…</p>",
              };
              editor.chain().focus().insertContent(snippets[v] ?? "").run();
              e.target.value = "";
            }}>
              <option value="">Template ▾</option>
              <option value="points">Key points</option>
              <option value="quote">Quote feature</option>
              <option value="section">New section</option>
            </select>
            <button type="button" className="tool" title="Insert image" onClick={() => imageInputRef.current?.click()}>▣</button>
            <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImageFile(f); }} />
            <button type="button" className={t(Boolean(editor?.isActive("bulletList")))} title="Bullet list" onClick={() => editor?.chain().focus().toggleBulletList().run()}>•≡</button>
            <button type="button" className={t(Boolean(editor?.isActive("orderedList")))} title="Numbered list" onClick={() => editor?.chain().focus().toggleOrderedList().run()}>1≡</button>
            <button type="button" className="tool" title="Divider" onClick={() => editor?.chain().focus().setHorizontalRule().run()}>—</button>
            <select aria-label="Alignment" defaultValue="" onChange={(e) => { if (e.target.value) editor?.chain().focus().setTextAlign(e.target.value).run(); }}>
              <option value="">Align</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
            </select>
          </div>

          <div className={numbered ? "editor-canvas numbered-sections" : "editor-canvas"}>
            <input
              className="editor-title-input"
              value={title}
              onChange={(e) => { setTitle(e.target.value); slugifyTitle(e.target.value); }}
              placeholder="Title"
              aria-label="Article title"
            />
            <input
              className="editor-subtitle-input"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Add a subtitle…"
              aria-label="Article subtitle"
            />
            <div className="editor-authors">
              {authors.map((a) => (
                <span key={a} className="author-chip">
                  {a}
                  <button type="button" aria-label={`Remove ${a}`} onClick={() => setAuthors(authors.filter((x) => x !== a))}>×</button>
                </span>
              ))}
              <datalist id="author-suggestions">
                {authorSuggestions.map((n) => <option key={n} value={n} />)}
              </datalist>
              <input
                value={authorInput}
                onChange={(e) => setAuthorInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && authorInput.trim()) {
                    e.preventDefault();
                    setAuthors([...authors, authorInput.trim()]);
                    setAuthorInput("");
                  }
                }}
                placeholder="Add author + Enter"
                list="author-suggestions"
                aria-label="Add author"
              />
            </div>
            {editor && slashOpen && (
              <div className="slash-menu" role="menu" aria-label="Insert block">
                <button type="button" onClick={() => { editor.chain().focus().deleteRange({ from: editor.state.selection.from - 1, to: editor.state.selection.from }).toggleHeading({ level: 2 }).run(); setSlashOpen(false); }}>H2 Heading</button>
                <button type="button" onClick={() => { editor.chain().focus().deleteRange({ from: editor.state.selection.from - 1, to: editor.state.selection.from }).toggleBlockquote().run(); setSlashOpen(false); }}>Quote</button>
                <button type="button" onClick={() => { editor.chain().focus().deleteRange({ from: editor.state.selection.from - 1, to: editor.state.selection.from }).toggleBulletList().run(); setSlashOpen(false); }}>Bullet list</button>
                <button type="button" onClick={() => { editor.chain().focus().deleteRange({ from: editor.state.selection.from - 1, to: editor.state.selection.from }).setHorizontalRule().run(); setSlashOpen(false); }}>Divider</button>
                <button type="button" onClick={() => { setSlashOpen(false); imageInputRef.current?.click(); }}>Image</button>
              </div>
            )}
            {editor && bubble && (
              <div className="bubble-menu bubble-floating" style={{ left: bubble.x, top: bubble.y }} role="toolbar" aria-label="Selection formatting">
                <button type="button" className={t(Boolean(editor.isActive("bold")))} onClick={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></button>
                <button type="button" className={t(Boolean(editor.isActive("italic")))} onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></button>
                <button type="button" className={t(Boolean(editor.isActive("highlight")))} onClick={() => editor.chain().focus().toggleHighlight().run()}>Highlight</button>
                <button type="button" onClick={insertLink}>Link</button>
                <button type="button" className={t(Boolean(editor.isActive("blockquote")))} onClick={() => editor.chain().focus().toggleBlockquote().run()}>Quote</button>
              </div>
            )}
            <EditorContent editor={editor} />
            <button type="button" className="btn small editor-settings-fab" onClick={() => setMode("settings")}>⚙ Settings</button>
          </div>
          {error && <p className="error">{error}</p>}
        </>
      )}
    </div>
  );
}
