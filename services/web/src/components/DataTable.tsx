import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "../api/client";

export interface DataColumn<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
}

export interface BulkAction<T> {
  label: string;
  /** Runs once with every selected row; the table reloads afterwards. */
  run: (rows: T[]) => Promise<void> | void;
  destructive?: boolean;
}

interface Props<T> {
  /** REST list path, e.g. "/api/payments/" */
  fetchPath: string;
  columns: DataColumn<T>[];
  /** Optional extra query params (without leading ?) */
  query?: string;
  searchPlaceholder?: string;
  reloadKey?: string;
  /** Stable identity for selection; defaults to row.id when present. */
  rowKey?: (row: T) => string | number;
  /** Enables the checkbox column and the bulk action bar. */
  bulkActions?: BulkAction<T>[];
}

/**
 * Modern server-paginated table: 15 rows/page by default (10/25/50 via the
 * rows selector), search, prev/next + page info, optional bulk selection,
 * themed to the brand.
 */
export default function DataTable<T>({
  fetchPath, columns, query = "", searchPlaceholder = "Search…", reloadKey = "",
  rowKey, bulkActions,
}: Props<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [bulkBusy, setBulkBusy] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const firstRun = useRef(true);

  const keyOf = useCallback((row: T, index = 0): string | number => {
    if (rowKey) return rowKey(row);
    const id = (row as unknown as Record<string, unknown>)["id"];
    return id === undefined || id === null ? `idx-${index}` : (id as string | number);
  }, [rowKey]);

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

  useEffect(() => {
    // Selection never survives a data change (rows may have moved pages).
    setSelected(new Set());
  }, [rows]);

  const pages = Math.max(1, Math.ceil(count / pageSize));
  const cell = (row: T, col: DataColumn<T>) =>
    col.render ? col.render(row) : String((row as unknown as Record<string, unknown>)[col.key] ?? "—");
  const allOnPage = rows.length > 0 && rows.every((r, i) => selected.has(keyOf(r, i)));
  const colSpan = columns.length + (bulkActions ? 1 : 0);

  function toggle(row: T, index: number) {
    const key = keyOf(row, index);
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allOnPage ? new Set() : new Set(rows.map((r, i) => keyOf(r, i))));
  }

  async function runBulk(action: BulkAction<T>) {
    const chosen = rows.filter((r, i) => selected.has(keyOf(r, i)));
    if (!chosen.length) return;
    if (action.destructive && !window.confirm(`${action.label} ${chosen.length} selected record(s)?`)) return;
    setBulkBusy(action.label);
    setError("");
    try {
      await action.run(chosen);
      setSelected(new Set());
      await load(page, pageSize, search);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk action failed part-way.");
    } finally {
      setBulkBusy("");
    }
  }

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
      {bulkActions && selected.size > 0 && (
        <div className="bulk-bar" role="region" aria-label="Bulk actions">
          <strong>{selected.size} selected</strong>
          {bulkActions.map((action) => (
            <button
              key={action.label}
              type="button"
              className={action.destructive ? "btn small danger" : "btn small"}
              disabled={Boolean(bulkBusy)}
              onClick={() => void runBulk(action)}
            >
              {bulkBusy === action.label ? `${action.label}…` : action.label}
            </button>
          ))}
          <button type="button" className="linklike" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <div className="table-wrap">
        <table className="table data-table">
          <thead>
            <tr>
              {bulkActions && (
                <th className="select-col">
                  <input type="checkbox" checked={allOnPage} onChange={toggleAll}
                    aria-label="Select all rows on this page" />
                </th>
              )}
              {columns.map((c) => <th key={c.key}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={colSpan} className="muted">Loading…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={colSpan} className="muted">No records match.</td></tr>}
            {!loading && rows.map((row, i) => (
              <tr key={i} className={selected.has(keyOf(row, i)) ? "row-selected" : ""}>
                {bulkActions && (
                  <td className="select-col">
                    <input type="checkbox" checked={selected.has(keyOf(row, i))} onChange={() => toggle(row, i)}
                      aria-label="Select row" />
                  </td>
                )}
                {columns.map((c) => <td key={c.key}>{cell(row, c)}</td>)}
              </tr>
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
