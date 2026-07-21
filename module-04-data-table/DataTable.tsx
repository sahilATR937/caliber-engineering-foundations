import { useMemo, useState } from "react";

export type Column<T> = {
  key: keyof T;
  label?: string;
  sortFn?: (a: T, b: T) => number;
};

type SortState<T> = {
  key: keyof T;
  direction: "asc" | "desc";
} | null;

type DataTableProps<T> = {
  data: T[];
  columns: Column<T>[];
  pageSize?: number;
};

export function DataTable<T extends Record<string, unknown>>({
  data,
  columns,
  pageSize = 10,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState<T>>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    if (!query.trim()) return data;
    const q = query.trim().toLowerCase();
    return data.filter((row) =>
      columns.some((col) => {
        const value = row[col.key];
        if (value === null || value === undefined) return false;
        return String(value).toLowerCase().includes(q);
      })
    );
  }, [data, columns, query]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    const copy = [...filtered];
    copy.sort((a, b) => {
      let result: number;
      if (col?.sortFn) {
        result = col.sortFn(a, b);
      } else {
        const av = a[sort.key];
        const bv = b[sort.key];
        if (typeof av === "number" && typeof bv === "number") {
          result = av - bv;
        } else {
          result = String(av ?? "").localeCompare(String(bv ?? ""));
        }
      }
      return sort.direction === "asc" ? result : -result;
    });
    return copy;
  }, [filtered, sort, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const clampedPage = Math.min(page, totalPages);
  const pageRows = sorted.slice(
    (clampedPage - 1) * pageSize,
    clampedPage * pageSize
  );

  function handleSort(key: keyof T) {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    setPage(1);
  }

  return (
    <div>
      <input
        type="text"
        value={query}
        onChange={(e) => handleQueryChange(e.target.value)}
        placeholder="Search..."
      />
      <table>
        <thead>
          <tr>
            {columns.map((col) => {
              const isSorted = sort?.key === col.key;
              const arrow = isSorted
                ? sort!.direction === "asc"
                  ? " ▲"
                  : " ▼"
                : "";
              return (
                <th
                  key={String(col.key)}
                  onClick={() => handleSort(col.key)}
                  style={{ cursor: "pointer", userSelect: "none" }}
                >
                  {col.label ?? String(col.key)}
                  {arrow}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {pageRows.map((row, i) => (
            <tr key={i}>
              {columns.map((col) => (
                <td key={String(col.key)}>{String(row[col.key] ?? "")}</td>
              ))}
            </tr>
          ))}
          {pageRows.length === 0 && (
            <tr>
              <td colSpan={columns.length}>No results</td>
            </tr>
          )}
        </tbody>
      </table>
      <div>
        <button
          disabled={clampedPage <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Prev
        </button>
        <span>
          {" "}
          Page {clampedPage} of {totalPages}{" "}
        </span>
        <button
          disabled={clampedPage >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        >
          Next
        </button>
      </div>
    </div>
  );
}
