export const ROUND_STATUS_BN: Record<string, string> = {
  created: "তৈরি হয়েছে",
  betting_open: "বেট চলছে",
  betting_locked: "বেট বন্ধ",
  result_ready: "ফলাফল তৈরি",
  drawing: "ড্র চলছে",
  result_revealed: "ফলাফল প্রকাশ",
  settling: "পেআউট চলছে",
  settled: "পেআউট শেষ",
  closed: "শেষ",
  cancelled: "বাতিল",
  refunding: "ফেরত দেওয়া হচ্ছে",
  refunded: "ফেরত দেওয়া হয়েছে",
};

export const RUNTIME_STATUS_BN: Record<string, { label: string; tone: "ok" | "warn" | "bad" }> = {
  running: { label: "চলছে", tone: "ok" },
  paused: { label: "বিরতিতে", tone: "warn" },
  stopped: { label: "বন্ধ", tone: "bad" },
  degraded: { label: "সমস্যা আছে", tone: "bad" },
};

export const CONFIG_STATUS_BN: Record<string, string> = {
  draft: "ড্রাফট",
  review_pending: "অনুমোদনের অপেক্ষায়",
  published: "চালু আছে",
  retired: "পুরোনো",
};

export const seconds = (ms: number) => `${Number((ms / 1000).toFixed(1))} সেকেন্ড`;
