import { lazy, Suspense, useEffect, useState } from "react";

import { api } from "./api/client";
import { SkeletonList } from "./components/Skeleton";

import Home from "./pages/Home";

// Route-level code splitting: visitors download the staff portal (the largest
// module), member portal and detail pages only when they navigate there.
const About = lazy(() => import("./pages/About"));
const Admin = lazy(() => import("./pages/Admin"));
const EventDetail = lazy(() => import("./pages/EventDetail"));
const ArticleDetail = lazy(() => import("./pages/ArticleDetail"));
const CartPage = lazy(() => import("./pages/CartPage"));
const Contact = lazy(() => import("./pages/Contact"));
const Discourse = lazy(() => import("./pages/Discourse"));
const Donate = lazy(() => import("./pages/Donate"));
const Events = lazy(() => import("./pages/Events"));
const Join = lazy(() => import("./pages/Join"));
const Media = lazy(() => import("./pages/Media"));
const MediaDetail = lazy(() => import("./pages/MediaDetail"));
const News = lazy(() => import("./pages/News"));
const Petitions = lazy(() => import("./pages/Petitions"));
const PetitionDetailPage = lazy(() => import("./pages/PetitionDetailPage"));
const Portal = lazy(() => import("./pages/Portal"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Resources = lazy(() => import("./pages/Resources"));
const Shop = lazy(() => import("./pages/Shop"));
const Team = lazy(() => import("./pages/Team"));
const WhyAik = lazy(() => import("./pages/WhyAik"));
import { getConsent, setConsent, trackPageView } from "./tracking/tracker";

export type Page =
  | "home" | "join" | "donate" | "events" | "petitions" | "media"
  | "resources" | "team" | "about" | "news" | "article" | "shop" | "cart" | "contact" | "portal" | "admin"
  | "eventDetail" | "productDetail" | "mediaDetail" | "petitionDetail" | "why" | "discourse";

/** Real URL paths (served by nginx SPA fallback). Staff portal = /staff. */
const PATHS: Record<Page, string> = {
  home: "/",
  join: "/join",
  donate: "/donate",
  events: "/events",
  petitions: "/petitions",
  media: "/media",
  resources: "/resources",
  team: "/team",
  about: "/about",
  news: "/news",
  article: "/news",
  shop: "/shop",
  cart: "/cart",
  contact: "/contact",
  portal: "/portal",
  admin: "/staff",
  eventDetail: "/events",
  productDetail: "/shop",
  mediaDetail: "/media",
  petitionDetail: "/petitions",
  why: "/why",
  discourse: "/discourse",
};

const NAV: { id: Page; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "join", label: "Join" },
  { id: "events", label: "Events" },
  { id: "petitions", label: "Petitions" },
  { id: "media", label: "Media Library" },
  { id: "resources", label: "Resources" },
  { id: "about", label: "About" },
  { id: "why", label: "Why AIK" },
  { id: "discourse", label: "Discourse" },
  { id: "team", label: "Team" },
  { id: "news", label: "News & Blog" },
  { id: "shop", label: "Shop" },
  { id: "contact", label: "Contact" },
  { id: "portal", label: "My AIK" },
];

function pageFromPath(pathname: string): Page {
  const clean = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (clean.startsWith("/news/")) return "article";
  if (clean.startsWith("/events/")) return "eventDetail";
  if (clean.startsWith("/shop/")) return "productDetail";
  if (clean.startsWith("/media/")) return "mediaDetail";
  if (clean.startsWith("/petitions/")) return "petitionDetail";
  const found = (Object.entries(PATHS) as [Page, string][]).find(
    ([, path]) => path !== "/" && clean === path,
  );
  return found ? found[0] : "home";
}

function initialTheme(): "light" | "dark" {
  const saved = localStorage.getItem("aik_theme");
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const [page, setPage] = useState<Page>(() => pageFromPath(window.location.pathname));
  const [maintenance, setMaintenance] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("aik_theme", theme);
  }, [theme]);

  useEffect(() => {
    // The staff portal has its own toggle (the public header is hidden there).
    const sync = () => setTheme(initialTheme());
    window.addEventListener("aik-theme-change", sync);
    return () => window.removeEventListener("aik-theme-change", sync);
  }, []);

  useEffect(() => {
    api.publicSettings()
      .then((s) => {
        setMaintenance(Boolean(s.maintenance_mode));
        if (s.tracking_enabled === false) localStorage.setItem("aik_tracking_consent", "essential");
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onPop = () => setPage(pageFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    trackPageView();
  }, [page]);

  const go = (p: Page) => {
    const path = PATHS[p];
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
    setPage(p);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      {page !== "admin" && <header className="site-header">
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
          <button
            className="btn small theme-toggle"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? "☀︎" : "☾"}
          </button>
          <button className="btn donate small" onClick={() => go("donate")}>
            Donate
          </button>
        </nav>
      </header>}

      <div key={page} className="page-fade">
      <Suspense fallback={<main className="narrow"><SkeletonList rows={4} /></main>}>
        {page === "home" && <Home go={go} />}
        {page === "join" && <Join />}
        {page === "donate" && <Donate />}
        {page === "events" && <Events />}
        {page === "petitions" && <Petitions />}
        {page === "media" && <Media />}
        {page === "resources" && <Resources />}
        {page === "team" && <Team />}
        {page === "about" && <About />}
        {page === "why" && <WhyAik />}
        {page === "discourse" && <Discourse />}
        {page === "news" && <News />}
        {page === "article" && <ArticleDetail />}
        {page === "eventDetail" && <EventDetail />}
        {page === "productDetail" && <ProductDetail />}
        {page === "mediaDetail" && <MediaDetail />}
        {page === "petitionDetail" && <PetitionDetailPage />}
        {page === "shop" && <Shop />}
        {page === "cart" && <CartPage />}
        {page === "contact" && <Contact />}
        {page === "portal" && <Portal />}
        {page === "admin" && <Admin onPreview={() => go("home")} />}
      </Suspense>
      </div>

      {page !== "admin" && <ConsentBanner />}
      {page !== "admin" && <footer className="site-footer">
        <img src="/aik-logo.png" alt="AIK logo" className="footer-logo" />
        <p>
          Atheists In Kenya Society · Summit House, Moi Avenue, Nairobi · +254 799 919 666 ·
          hello@atheistsinkenya.org
        </p>
        <p className="muted">Dedicated to equality for atheists and other non-religious individuals.</p>
        <p>
          <a href="/team">Meet the team</a> · <a href="/staff">Staff sign-in</a>
        </p>
      </footer>}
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
