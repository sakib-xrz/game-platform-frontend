import { cn } from "@/lib/utils";

/**
 * Logo mark: a game chip (notched coin) holding three rising ledger bars —
 * the console's job in one picture: game coins in, company profit tracked.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" role="img" aria-label="লোগো" className={cn("size-9 shrink-0", className)}>
      <circle cx="20" cy="20" r="19" fill="#b7791f" />
      <circle cx="20" cy="20" r="15.5" fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="3" strokeDasharray="4.06 4.06" />
      <circle cx="20" cy="20" r="12" fill="#13233a" />
      <rect x="13.5" y="21" width="3.2" height="5" rx="1" fill="#f5c46b" />
      <rect x="18.4" y="17.5" width="3.2" height="8.5" rx="1" fill="#f5c46b" />
      <rect x="23.3" y="14" width="3.2" height="12" rx="1" fill="#fff" />
    </svg>
  );
}

/** Mark + product name. `tone="dark"` for navy backgrounds. */
export function BrandLockup({ tone = "dark", size = "md", className }: { tone?: "dark" | "light"; size?: "md" | "lg"; className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <BrandMark className={size === "lg" ? "size-11" : undefined} />
      <div className="min-w-0 leading-tight">
        <p className={cn("truncate font-semibold", size === "lg" ? "text-lg" : "text-[15px]", tone === "dark" ? "text-white" : "text-navy")}>গেম প্ল্যাটফর্ম</p>
        <p className={cn("text-xs", tone === "dark" ? "text-white/60" : "text-muted")}>অ্যাডমিন কন্ট্রোল</p>
      </div>
    </div>
  );
}
