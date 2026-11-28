import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Page title, one plain sentence about the page, and its main actions. Stacks on mobile. */
export function PageHeader({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-2xl font-bold leading-tight text-navy sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>}
    </header>
  );
}

/** A titled block of the page. Use for each distinct job on a page, not as decoration. */
export function Section({ title, description, actions, children, className, bodyClassName }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("rounded-2xl border border-line bg-white", className)}>
      {(title || actions) && (
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
          <div className="min-w-0">
            {title && <h2 className="text-lg font-semibold leading-snug text-navy">{title}</h2>}
            {description && <p className="mt-0.5 max-w-3xl text-sm leading-relaxed text-muted">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("px-4 py-4 sm:px-6 sm:py-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** What to show when a list is empty: say what is missing and what to do. */
export function EmptyState({ title, description, action, icon }: { title: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-paper px-4 py-10 text-center">
      {icon && <div className="text-muted [&_svg]:size-6">{icon}</div>}
      <p className="font-semibold text-navy">{title}</p>
      {description && <p className="max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Placeholder for a list of cards (alerts, history, approvals) until data arrives. */
export function ListSkeleton({ items = 3 }: { items?: number }) {
  return (
    <ul className="space-y-3" role="status" aria-label="লোড হচ্ছে" aria-busy="true">
      {Array.from({ length: items }, (_, index) => (
        <li key={index} className="space-y-2 rounded-xl border border-line p-4">
          <span className="block h-4 w-1/3 animate-pulse rounded bg-slate-200/70" />
          <span className="block h-3 w-full animate-pulse rounded bg-slate-100" />
          <span className="block h-3 w-2/3 animate-pulse rounded bg-slate-100" />
        </li>
      ))}
    </ul>
  );
}

/** Grey placeholder blocks while data loads. */
export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-slate-200/70", className)} aria-hidden="true" />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="লোড হচ্ছে">
      <SkeletonBlock className="h-9 w-64" />
      <SkeletonBlock className="h-28 w-full" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => <SkeletonBlock key={index} className="h-24" />)}
      </div>
      <SkeletonBlock className="h-72 w-full" />
    </div>
  );
}
