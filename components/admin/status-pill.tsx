const STATUS_BN: Record<string, string> = {
  running: "চলছে", paused: "বিরতি", stopped: "বন্ধ", published: "পাবলিশড", draft: "ড্রাফট", review_pending: "অনুমোদনের অপেক্ষায়", retired: "পুরোনো",
  betting_open: "বেট চলছে", betting_locked: "বেট বন্ধ", result_ready: "ফলাফল তৈরি", drawing: "ড্র চলছে", result_revealed: "ফলাফল প্রকাশ", settling: "পেআউট চলছে", settled: "পেআউট শেষ", closed: "শেষ", cancelled: "বাতিল", refunding: "ফেরত চলছে", refunded: "ফেরত শেষ",
  active: "চালু", maintenance: "মেইনটেন্যান্স", disabled: "বন্ধ", degraded: "সমস্যা আছে", healthy: "ঠিক আছে", pending: "অপেক্ষমাণ", approved: "অনুমোদিত", rejected: "প্রত্যাখ্যাত", expired: "মেয়াদোত্তীর্ণ", applied: "চালু হয়েছে", locked: "লক",
};

export function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const tone = normalized === "running" || normalized === "published" || normalized === "betting_open" ? "is-positive" : normalized === "paused" || normalized === "draft" || normalized === "drawing" ? "is-warning" : normalized === "degraded" || normalized === "cancelled" ? "is-danger" : "";
  return <span className={`admin-status-pill ${tone}`}><i aria-hidden="true" />{STATUS_BN[normalized] ?? status.replaceAll("_", " ")}</span>;
}
