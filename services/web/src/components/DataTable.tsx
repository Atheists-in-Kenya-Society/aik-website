import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "../api/client";

export interface DataColumn<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
}

interface Props<T> {
  /** REST list path, e.g. "/api/payments/" */
  fetchPath: string;
  columns: DataColumn<T>[];
  /** Optional extra query params (without leading ?) */
  query?: string;
  searchPlaceholder?: string;
  reloadKey?: string;
}

/**
 * Modern server-paginated table: 15 rows/page by default (10/25/50 via the
 * rows selector), search, prev/next + page info, themed to the brand.
 */
export default function DataTable<T>({
  fetchPath, columns, query = "", searchPlaceholder = "Search…", reloadKey = "",
}: Props<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const firstRun = useRef(true);

  const load = useCallback(async (p: number, size: number, q: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await api.fetchPage<T>(fetchPath, p, size, q);
      setRows(res.results);
      setCount(res.count);
      setPage(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load rows.");
    } finally {
      setLoading(false);
    }
  }, [fetchPath]);

  useEffect(() => {
    void load(page, pageSize, search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    // Debounced search, including clearing back to the full list (the old
    // guard skipped reloads when the box was emptied).
    if (firstRun.current) { firstRun.current = false; return; }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void load(1, pageSize, search), search ? 350 : 0);
    return () => window.clearTimeout(timer.current);
  }, [search, load, pageSize]);

  const pages = Math.max(1, Math.ceil(count / pageSize));
  const cell = (row: T, col: DataColumn<T>) =>
    col.render ? col.render(row) : String((row as unknown as Record<string, unknown>)[col.key] ?? "—");

  return (
    <div className="data-table-wrap">
      <div className="data-table-toolbar">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label="Search table"
        />
        <span className="muted">{count} record{count === 1 ? "" : "s"}</span>
        <label className="data-table-size">
          Rows
          <select value={pageSize} onChange={(e) => { const s = Number(e.target.value); setPageSize(s); void load(1, s, search); }}>
            {[15, 30, 50].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="table-wrap">
        <table className="table data-table">
          <thead>
            <tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={columns.length} className="muted">Loading…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={columns.length} className="muted">No records match.</td></tr>}
            {!loading && rows.map((row, i) => (
              <tr key={i}>{columns.map((c) => <td key={c.key}>{cell(row, c)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="data-table-pager">
        <button type="button" className="btn small" disabled={page <= 1 || loading} onClick={() => void load(page - 1, pageSize, search)}>← Prev</button>
        <span>Page {page} of {pages}</span>
        <button type="button" className="btn small" disabled={page >= pages || loading} onClick={() => void load(page + 1, pageSize, search)}>Next →</button>
      </div>
    </div>
  );
}
