import type { CSSProperties } from "react";

import type { Article } from "../api/types";

/** Public article renderer: applies the article's design settings
 *  (theme colour, heading/body fonts, scale, dividers, numbering,
 *  indentation) and renders appendix / references / footnotes sections. */
export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inline(s: string): string {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" rel="noreferrer" target="_blank">$1</a>');
}

const THEMES: Record<string, { bg: string; ink: string; heading: string }> = {
  navy: { bg: "#ffffff", ink: "#1a114b", heading: "#1a114b" },
  orange: { bg: "#fffaf1", ink: "#3d2c07", heading: "#7a4700" },
  sepia: { bg: "#f8f1de", ink: "#453214", heading: "#5b3d0e" },
  slate: { bg: "#f4f6f8", ink: "#26303a", heading: "#33475b" },
};
const FONTS: Record<string, string> = {
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
};
const SCALES: Record<string, string> = { s: "0.95rem", m: "1.07rem", l: "1.2rem" };

export function stripBodyText(article: Article): string {
  const raw = article.body_html || article.body || "";
  const tmp = document.createElement("div");
  tmp.innerHTML = raw;
  let text = (tmp.textContent || raw).replace(/\\n/g, "\n");
  text = text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/>\s?/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return text;
}

export function renderArticleHtml(article: Article): string {
  const numbered = Boolean(article.numbered_sections);
  const fontScale = SCALES[article.font_scale ?? "m"] ?? SCALES.m;
  let sectionNo = 0;
  const parts: string[] = [];
  custom: {
    const source = (article.body ?? "").includes("\\n") && !(article.body ?? "").includes("\n\n")
      ? (article.body ?? "").replace(/\\n/g, "\n")
      : (article.body ?? "");
    const lines = source.split("\n");
    let i = 0;
    let para: string[] = [];
    const flushPara = () => {
      if (para.length) {
        parts.push(`<p>${inline(para.join(" "))}</p>`);
        para = [];
      }
    };
    while (i < lines.length) {
      const raw = lines[i];
      const line = raw.trim();
      if (line === "") { flushPara(); i++; continue; }
      if (line === "---" || line === "***") {
        flushPara();
        const cls = article.divider_style ?? "line";
        if (cls !== "none") parts.push(`<hr class="ab-div ab-div-${cls}" />`);
        i++; continue;
      }
      if (line.startsWith(">")) {
        flushPara();
        const quote: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          quote.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        parts.push(`<blockquote>${inline(quote.join(" "))}</blockquote>`);
        continue;
      }
      const h = line.match(/^(#{1,3})\s+(.*)$/);
      if (h) {
        flushPara();
        const level = h[1].length;
        let text = h[2];
        if (level === 2 && numbered && !/^\d+[.)]\s/.test(text)) {
          sectionNo += 1;
          text = `${sectionNo}. ${text}`;
        }
        parts.push(`<h${level}>${inline(text)}</h${level}>`);
        i++; continue;
      }
      if (/^[-*]\s+/.test(line)) {
        flushPara();
        const items: string[] = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
          items.push(`<li>${inline(lines[i].trim().replace(/^[-*]\s+/, ""))}</li>`);
          i++;
        }
        parts.push(`<ul>${items.join("")}</ul>`);
        continue;
      }
      if (/^\d+[.)]\s+/.test(line)) {
        flushPara();
        const items: string[] = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          items.push(`<li>${inline(lines[i].trim().replace(/^\d+[.)]\s+/, ""))}</li>`);
          i++;
        }
        parts.push(`<ol>${items.join("")}</ol>`);
        continue;
      }
      para.push(line);
      i++;
    }
    flushPara();
  }
  void fontScale;
  return parts.join("\n");
}

export default function ArticleBody({ article }: { article: Article }) {
  const theme = THEMES[article.theme_color ?? "navy"] ?? THEMES.navy;
  const headingFont = FONTS[article.heading_font ?? "sans"] ?? FONTS.sans;
  const bodyFont = FONTS[article.body_font ?? "sans"] ?? FONTS.sans;
  const style: CSSProperties = {
    background: theme.bg,
    color: theme.ink,
    fontFamily: bodyFont,
    fontSize: SCALES[article.font_scale ?? "m"] ?? SCALES.m,
    borderRadius: 14,
    padding: "clamp(1rem, 3vw, 2rem)",
    ["--ab-heading" as string]: theme.heading,
    ["--ab-heading-font" as string]: headingFont,
  } as CSSProperties;

  const references = (article.references ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const footnotes = (article.footnotes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

  return (
    <article className={`article-body${article.indent_paragraphs ? " indent" : ""}`} style={style}>
      {(article as Article & { cover_image?: string | null }).cover_image ? (
        <img
          src={(article as Article & { cover_image?: string | null }).cover_image ?? undefined}
          alt=""
          style={{ width: "100%", borderRadius: 10, marginBottom: "1rem" }}
        />
      ) : null}
      {(article.body_html || (article.body ?? "").trim().startsWith("<")) ? (
        <div className="ab-rendered" dangerouslySetInnerHTML={{ __html: article.body_html || article.body }} />
      ) : (
        <div className="ab-rendered" dangerouslySetInnerHTML={{ __html: renderArticleHtml(article) }} />
      )}
      {article.appendix && (
        <section className="ab-section">
          <h2>Appendix</h2>
          <div className="ab-rendered" dangerouslySetInnerHTML={{ __html: renderArticleHtml({ ...article, body: article.appendix, numbered_sections: false }) }} />
        </section>
      )}
      {references.length > 0 && (
        <section className="ab-section">
          <h2>References</h2>
          <ol>
            {references.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ol>
        </section>
      )}
      {footnotes.length > 0 && (
        <section className="ab-section ab-footnotes">
          <h2>Footnotes</h2>
          <ol>
            {footnotes.map((fn, i) => (
              <li key={i}>{fn}</li>
            ))}
          </ol>
        </section>
      )}
      {article.author_bio && (
        <aside className="ab-author">
          <strong>About the author</strong>
          <p>{article.author_bio}</p>
        </aside>
      )}
    </article>
  );
}
