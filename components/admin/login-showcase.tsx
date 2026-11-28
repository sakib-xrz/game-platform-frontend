import { BellRing, CheckCircle2, LayoutDashboard, Scale, Users, Wallet } from "lucide-react";
import { BrandMark } from "@/components/admin/brand";
import { cn } from "@/lib/utils";

/**
 * Decorative preview of the console for the login screen. It is a picture,
 * not data: every number here is a sample and the whole block is aria-hidden.
 */
export function LoginShowcase() {
  const nav = [
    { icon: LayoutDashboard, label: "ড্যাশবোর্ড", active: true },
    { icon: Scale, label: "লাভ-লস" },
    { icon: Wallet, label: "ব্যালান্স" },
    { icon: Users, label: "প্লেয়ার" },
  ];
  const kpis = [
    { label: "মোট বেট", value: "12.5 লাখ", tone: "text-navy" },
    { label: "প্লেয়ারকে ফেরত", value: "7.8 লাখ", tone: "text-navy" },
    { label: "কোম্পানির লাভ", value: "4.7 লাখ", tone: "text-ledger" },
  ];
  const bars = [38, 52, 44, 63, 58, 72, 66, 84, 78, 92];
  const games = [
    { name: "গ্রিডি", on: true },
    { name: "তিন পাত্তি", on: true },
    { name: "লাকি 77", on: false },
  ];

  return (
    <div aria-hidden className="relative mx-auto w-full max-w-[640px] select-none [perspective:1600px]">
      <div className="origin-left overflow-hidden rounded-2xl bg-paper text-navy shadow-[0_40px_80px_-20px_rgba(0,0,0,0.6)] ring-1 ring-white/10 [transform:rotateY(-8deg)_rotateX(4deg)]">
        <div className="flex">
          <div className="w-36 shrink-0 bg-[#0d1a2c] p-3 text-white">
            <div className="mb-4 flex items-center gap-2"><BrandMark className="size-6" /><span className="text-[11px] font-semibold">গেম প্ল্যাটফর্ম</span></div>
            <ul className="space-y-1">
              {nav.map(({ icon: Icon, label, active }) => (
                <li key={label} className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px]", active ? "bg-white/10 text-white" : "text-white/60")}>
                  <Icon className="size-3.5" /> {label}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 flex-1 space-y-3 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold">আজকের সারাংশ</p>
              <span className="rounded-full bg-ledger-soft px-2 py-0.5 text-[10px] font-medium text-ledger">লাইভ</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {kpis.map((kpi) => (
                <div key={kpi.label} className="rounded-lg border border-line bg-white p-2.5">
                  <p className="truncate text-[10px] text-muted">{kpi.label}</p>
                  <p className={cn("mt-0.5 text-[15px] font-bold", kpi.tone)}>{kpi.value}</p>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-line bg-white p-3">
              <p className="mb-2 text-[10px] text-muted">গত 10 দিনের লাভ</p>
              <div className="flex h-20 items-end gap-1.5">
                {bars.map((height, index) => (
                  <span key={index} style={{ height: `${height}%` }} className={cn("flex-1 rounded-t-sm", index === bars.length - 1 ? "bg-ledger" : "bg-ledger/35")} />
                ))}
              </div>
            </div>
            <div className="divide-y divide-line rounded-lg border border-line bg-white">
              {games.map((game) => (
                <div key={game.name} className="flex items-center justify-between px-3 py-2">
                  <span className="text-[11px] font-medium">{game.name}</span>
                  <span className="flex items-center gap-2">
                    <span className={cn("text-[10px]", game.on ? "text-ledger" : "text-muted")}>{game.on ? "চালু" : "বিরতি"}</span>
                    <span className={cn("flex h-3.5 w-6 items-center rounded-full px-0.5", game.on ? "justify-end bg-ledger" : "justify-start bg-line")}>
                      <span className="size-2.5 rounded-full bg-white" />
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -right-4 -top-5 flex items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 text-navy shadow-xl xl:-right-10">
        <CheckCircle2 className="size-5 text-ledger" />
        <div className="leading-tight">
          <p className="text-[12px] font-semibold">নিয়ম সেভ হয়েছে</p>
          <p className="text-[10px] text-muted">লাভের লক্ষ্য 30% চালু</p>
        </div>
      </div>
      <div className="absolute -bottom-6 left-10 flex items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 text-navy shadow-xl">
        <span className="grid size-7 place-items-center rounded-full bg-coin-soft"><BellRing className="size-4 text-coin" /></span>
        <div className="leading-tight">
          <p className="text-[12px] font-semibold">2টি অনুমোদন অপেক্ষায়</p>
          <p className="text-[10px] text-muted">ব্যালান্স পরিবর্তন</p>
        </div>
      </div>
    </div>
  );
}
