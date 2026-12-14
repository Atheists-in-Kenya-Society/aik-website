import { useEffect, useState } from "react";

import Admin from "./pages/Admin";
import Media from "./pages/Media";
import Petitions from "./pages/Petitions";
import Contact from "./pages/Contact";
import Donate from "./pages/Donate";
import Events from "./pages/Events";
import Home from "./pages/Home";
import Join from "./pages/Join";
import News from "./pages/News";
import { getConsent, setConsent, trackPageView } from "./tracking/tracker";
import Portal from "./pages/Portal";
import Resources from "./pages/Resources";
import Shop from "./pages/Shop";

export type Page = "home" | "join" | "donate" | "events" | "news" | "contact" | "admin" | "portal" | "shop" | "resources" | "petitions" | "media";

const NAV: { id: Page; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "join", label: "Join" },
  { id: "events", label: "Events" },
  { id: "petitions", label: "Petitions" },
  { id: "media", label: "Media Library" },
  { id: "news", label: "News & Blog" },
  { id: "resources", label: "Resources" },
  { id: "shop", label: "Shop" },
  { id: "portal", label: "My AIK" },
  { id: "contact", label: "Contact" },
  { id: "admin", label: "Staff" },
];

function pageFromHash(): Page {
  const h = window.location.hash.replace("#", "") as Page;
  return NAV.some((n) => n.id === h) || h === "donate" ? h : "home";
}

export default function App() {
  const [page, setPage] = useState<Page>(pageFromHash);

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    trackPageView();
  }, [page]);

  const go = (p: Page) => {
    window.location.hash = p;
    setPage(p);
  };

  return (
    <>
      <header className="site-header">
        <button className="brand" onClick={() => go("home")}>
          <img src="/aik-logo.png" alt="AIK logo" />
          Atheists In Kenya Society
        </button>
        <nav>
          {NAV.map((n) => (
            <button key={n.id} className={page === n.id ? "active" : ""} onClick={() => go(n.id)}>
              {n.label}
            </button>
          ))}
          <button className="btn donate small" onClick={() => go("donate")}>
            Donate
          </button>
        </nav>
      </header>

      {page === "home" && <Home go={go} />}
      {page === "join" && <Join />}
      {page === "donate" && <Donate />}
      {page === "events" && <Events />}
      {page === "news" && <News />}
      {page === "resources" && <Resources />}
      {page === "shop" && <Shop />}
      {page === "portal" && <Portal />}
      {page === "contact" && <Contact />}
      {page === "admin" && <Admin />}

      <ConsentBanner />
      <footer className="site-footer">
        <img src="/aik-logo.png" alt="AIK logo" className="footer-logo" />
        <p>
          Atheists In Kenya Society · Summit House, Moi Avenue, Nairobi · +254 799 919 666 ·
          hello@atheistsinkenya.org
        </p>
        <p className="muted">Dedicated to equality for atheists and other non-religious individuals.</p>
      </footer>
    </>
  );
}


function ConsentBanner() {
  const [choice, setChoice] = useState(getConsent());
  if (choice !== null) return null;
  return (
    <div className="consent-banner" role="dialog" aria-label="Privacy choices">
      <p>
        We use first-party analytics to understand which pages, petitions and appeals help most.
        No advertising cookies, no raw IP storage.{" "}
        <button
          className="btn small primary"
          onClick={() => { setConsent("granted"); setChoice("granted"); trackPageView(); }}
        >
          Accept analytics
        </button>{" "}
        <button
          className="btn small"
          onClick={() => { setConsent("essential"); setChoice("essential"); }}
        >
          Essential only
        </button>
      </p>
    </div>
  );
}
