import { useEffect, useState } from "react";

import ArticleBody from "./ArticleBody";
import { api } from "../api/client";

/** Renders staff-editable CMS sections for a page (Portal → Pages & Hero).
 *  Renders nothing when the page has no published sections. */
export default function CmsSections({ pageKey }: { pageKey: string }) {
  const [sections, setSections] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    api.publicPage(pageKey)
      .then((r) => setSections(r.sections))
      .catch(() => setSections([]));
  }, [pageKey]);

  if (!sections.length) return null;
  return (
    <>
      {sections.map((s) => (
        <section key={String(s.section_key)} className="cms-section">
          {Boolean(s.heading) && <h2>{String(s.heading)}</h2>}
          <ArticleBody
            article={{
              body: String(s.body ?? ""),
              title: String(s.heading ?? ""),
              slug: String(s.section_key ?? ""),
              category: "",
              author: "",
              is_published: true,
              published_at: null,
            } as never}
          />
        </section>
      ))}
    </>
  );
}
