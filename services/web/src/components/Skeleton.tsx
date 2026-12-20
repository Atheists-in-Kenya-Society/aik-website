/** Shimmering placeholders shown while data loads (respects reduced motion). */

export function SkeletonLine({ width = "100%" }: { width?: string }) {
  return <span className="skeleton skeleton-line" style={{ width }} aria-hidden="true" />;
}

export function SkeletonCard() {
  return (
    <div className="skeleton skeleton-card" aria-hidden="true">
      <span className="skeleton skeleton-img" />
      <span className="skeleton skeleton-line" style={{ width: "40%" }} />
      <span className="skeleton skeleton-line" />
      <span className="skeleton skeleton-line" style={{ width: "80%" }} />
    </div>
  );
}

/** Card grid placeholder; announce once to screen readers instead of per card. */
export function SkeletonGrid({ cards = 6 }: { cards?: number }) {
  return (
    <div className="card-grid" role="status" aria-label="Loading content">
      <span className="visually-hidden">Loading…</span>
      {Array.from({ length: cards }, (_, i) => <SkeletonCard key={i} />)}
    </div>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="skeleton-stack" role="status" aria-label="Loading content">
      <span className="visually-hidden">Loading…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton skeleton-block" aria-hidden="true">
          <span className="skeleton skeleton-line" style={{ width: "30%" }} />
          <span className="skeleton skeleton-line" />
          <span className="skeleton skeleton-line" style={{ width: "65%" }} />
        </div>
      ))}
    </div>
  );
}
