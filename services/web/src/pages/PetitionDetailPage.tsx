import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { Petition } from "../api/types";
import { PetitionDetail } from "./Petitions";

export default function PetitionDetailPage() {
  const slug = window.location.pathname.replace(/^\/petitions\//, "").replace(/\/$/, "");
  const [petition, setPetition] = useState<Petition | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    api.listPetitions()
      .then((r) => {
        const found = r.results.find((p) => p.slug === slug);
        if (!found) setError("This petition could not be found.");
        else setPetition(found);
      })
      .catch(() => setError("Could not load this petition."));
  };
  useEffect(load, [slug]);

  if (error) return <main className="narrow"><p className="error">{error}</p><p><a href="/petitions">← All petitions</a></p></main>;
  if (!petition) return <main className="narrow"><p className="muted">Loading petition…</p></main>;

  return (
    <main>
      <p><a href="/petitions">← All petitions</a></p>
      <PetitionDetail petition={petition} onSigned={load} />
    </main>
  );
}
