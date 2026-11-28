import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "left" | "right";
  /** Shown as the card title on mobile (use for the row's name). */
  primary?: boolean;
  /** Leave out of the mobile card (for secondary details). */
  hideOnMobile?: boolean;
  className?: string;
};

/**
 * A real table on medium screens and up; below that each row becomes a card
 * with label/value pairs, so nothing needs sideways scrolling on a phone.
 * Columns are written once and drive both layouts.
 */
/** Placeholder rows shaped like the real table, shown until the first data arrives. */
function TableSkeleton<T>({ columns, rows = 5 }: { columns: Column<T>[]; rows?: number }) {
  return (
    <div role="status" aria-label="লোড হচ্ছে" aria-busy="true">
      <div className="hidden md:block">
        <div className="flex gap-3 border-b border-line pb-2.5">
          {columns.map((column) => <span key={column.key} className="h-4 flex-1 animate-pulse rounded bg-slate-200/70" />)}
        </div>
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex gap-3 border-b border-line py-3.5 last:border-0">
            {columns.map((column) => <span key={column.key} className="h-4 flex-1 animate-pulse rounded bg-slate-100" />)}
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:hidden">
        {Array.from({ length: Math.min(rows, 3) }, (_, index) => (
          <div key={index} className="space-y-2 rounded-xl border border-line p-3">
            <span className="block h-4 w-1/2 animate-pulse rounded bg-slate-200/70" />
            <span className="block h-3 w-full animate-pulse rounded bg-slate-100" />
            <span className="block h-3 w-3/4 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <span className="sr-only">লোড হচ্ছে…</span>
    </div>
  );
}

export function ResponsiveTable<T>({ columns, rows, rowKey, onRowClick, selectedKey, empty, caption, loading = false }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; onRowClick?: (row: T) => void; selectedKey?: string | null; empty?: ReactNode; caption?: string; /** True until the first response arrives: shows placeholder rows instead of the empty message. */ loading?: boolean }) {
  if (!rows.length) return loading ? <TableSkeleton columns={columns} /> : <>{empty ?? null}</>;
  const primary = columns.find((column) => column.primary);
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line text-left text-muted">
              {columns.map((column) => (
                <th key={column.key} scope="col" className={cn("whitespace-nowrap px-3 py-2.5 font-medium first:pl-0 last:pr-0", column.align === "right" && "text-right", column.className)}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const key = rowKey(row);
              return (
                <tr
                  key={key}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={onRowClick ? (event) => { if (event.key === "Enter") onRowClick(row); } : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-selected={selectedKey === key || undefined}
                  className={cn(
                    "border-b border-line last:border-0",
                    onRowClick && "cursor-pointer hover:bg-paper",
                    selectedKey === key && "bg-coin-soft hover:bg-coin-soft",
                  )}
                >
                  {columns.map((column) => (
                    <td key={column.key} className={cn("px-3 py-3 align-middle first:pl-0 last:pr-0", column.align === "right" && "text-right", column.className)}>
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="grid gap-3 md:hidden">
        {rows.map((row) => {
          const key = rowKey(row);
          const body = (
            <>
              {primary && <div className="mb-2 font-semibold text-navy">{primary.cell(row)}</div>}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                {columns
                  .filter((column) => !column.primary && !column.hideOnMobile)
                  .map((column) => (
                    <div key={column.key} className="min-w-0">
                      <dt className="text-xs text-muted">{column.header}</dt>
                      <dd className="min-w-0 break-words">{column.cell(row)}</dd>
                    </div>
                  ))}
              </dl>
            </>
          );
          return (
            <li key={key}>
              {onRowClick ? (
                <button
                  type="button"
                  onClick={() => onRowClick(row)}
                  className={cn("w-full rounded-xl border border-line bg-white p-3 text-left", selectedKey === key && "border-coin bg-coin-soft")}
                >
                  {body}
                </button>
              ) : (
                <div className="rounded-xl border border-line bg-white p-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
