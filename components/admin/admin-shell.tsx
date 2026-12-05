"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, BookOpen, ChevronDown, CircleDollarSign, Dices, Gamepad2, KeyRound, LayoutDashboard, LogOut, Menu, ShieldCheck, Smartphone, Spade, Trash2, TrendingUp, UserCog, Users } from "lucide-react";
import { type ComponentType, type ReactNode, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { adminClient, adminFetch } from "@/lib/admin-client";
import {
  hasAdminPermission,
  roleLabel,
  type AdminPermission,
} from "@/lib/admin-permissions";
import { formatRelative } from "@/lib/admin-format";
import { BrandLockup } from "@/components/admin/brand";
import { cn } from "@/lib/utils";
import type { AdminApproval, AdminIdentity } from "@/types/admin";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  permission: AdminPermission;
};

type NavGroup = { label: string; items: NavItem[] };

/** Grouped by what the admin is trying to do, not by how the system is built. */
const NAV_GROUPS: NavGroup[] = [
  {
    label: "সারাংশ",
    items: [
      {
        href: "/admin",
        label: "ড্যাশবোর্ড",
        icon: LayoutDashboard,
        permission: "dashboard.read",
      },
      {
        href: "/admin/house-profit",
        label: "লাভ-লস নিয়ন্ত্রণ",
        icon: TrendingUp,
        permission: "dashboard.read",
      },
    ],
  },
  {
    label: "গেম",
    items: [
      {
        href: "/admin/greedy",
        label: "গ্রিডি",
        icon: Dices,
        permission: "game.config.draft.create",
      },
      {
        href: "/admin/greedy-classic",
        label: "মাঙ্কি হুইল",
        icon: Gamepad2,
        permission: "game.config.draft.create",
      },
      {
        href: "/admin/lucky-77",
        label: "লাকি 77",
        icon: ShieldCheck,
        permission: "game.config.draft.create",
      },
      {
        href: "/admin/teen-patti",
        label: "তিন পাত্তি",
        icon: Spade,
        permission: "game.config.draft.create",
      },
    ],
  },
  {
    label: "টাকা ও প্লেয়ার",
    items: [
      {
        href: "/admin/balance",
        label: "ইউজারের ব্যালান্স",
        icon: CircleDollarSign,
        permission: "wallet.adjust.create",
      },
      {
        href: "/admin/platform-users",
        label: "প্ল্যাটফর্ম ইউজার",
        icon: Users,
        permission: "platform.user.read",
      },
    ],
  },
  {
    label: "সেটআপ",
    items: [
      {
        href: "/admin/apps",
        label: "প্ল্যাটফর্ম অ্যাপ",
        icon: Smartphone,
        permission: "platform.app.read",
      },
      {
        href: "/admin/admins",
        label: "অ্যাডমিন ব্যবস্থাপনা",
        icon: UserCog,
        permission: "admin.manage",
      },
      {
        href: "/admin/data-purge",
        label: "ডেটা মুছুন",
        icon: Trash2,
        permission: "data.purge",
      },
      {
        href: "/admin/integration",
        label: "ইন্টিগ্রেশন গাইড",
        icon: BookOpen,
        permission: "dashboard.read",
      },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

const isActive = (pathname: string, href: string) =>
  href === "/admin"
    ? pathname === "/admin"
    : pathname === href || pathname.startsWith(`${href}/`);

/** Where to go to act on an approval request. */
const approvalHref = (action: string): string => {
  if (action.startsWith("house_profit."))
    return "/admin/house-profit?tab=advanced&old=history";
  if (action.startsWith("wallet.")) return "/admin/balance";
  if (action.startsWith("greedy_classic."))
    return "/admin/greedy-classic?tab=history";
  if (action.startsWith("greedy.")) return "/admin/greedy?tab=history";
  if (action.startsWith("lucky_77.")) return "/admin/lucky-77?tab=history";
  if (action.startsWith("teen_patti.")) return "/admin/teen-patti?tab=history";
  return "/admin";
};

const approvalLabel = (action: string): string => {
  if (action === "house_profit.update") return "লাভ-লসের নিয়ম বদল";
  if (action === "wallet.adjust") return "ব্যালান্স পরিবর্তন";
  if (action.endsWith(".config.publish")) return "গেমের কনফিগ পাবলিশ";
  if (action.endsWith(".round.cancel")) return "রাউন্ড বাতিল";
  return action;
};

function Navigation({
  pathname,
  identity,
  mobile = false,
}: {
  pathname: string;
  identity: AdminIdentity;
  mobile?: boolean;
}) {
  return (
    <nav aria-label="প্রধান মেনু" className="space-y-5 px-3">
      {NAV_GROUPS.map((group) => {
        const items = group.items.filter((item) =>
          hasAdminPermission(identity.role, item.permission),
        );
        if (!items.length) return null;
        return (
          <div key={group.label}>
            <p className="mb-1 px-3 text-xs font-semibold text-white/50">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                const link = (
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] text-white/75 transition-colors hover:bg-white/10 hover:text-white",
                      active &&
                        "bg-white/12 font-semibold text-white shadow-[inset_3px_0_0_var(--color-coin)]",
                    )}
                  >
                    <Icon className="size-4.5 shrink-0" />
                    {label}
                  </Link>
                );
                return (
                  <li key={href}>
                    {mobile ? <SheetClose asChild>{link}</SheetClose> : link}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex h-16 items-center px-6">
      <BrandLockup />
    </div>
  );
}

function ApprovalsBell({ identity }: { identity: AdminIdentity }) {
  const approvals = useQuery({
    queryKey: ["admin", "shell", "approvals"],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 30_000,
    enabled: hasAdminPermission(identity.role, "approval.read"),
    // The bell must never interrupt the page with an error.
    meta: { silent: true },
  });
  const waiting = (approvals.data?.data ?? []).filter(
    (item: AdminApproval) =>
      (item.status === "pending" &&
        item.requested_by_admin_id !== identity.id) ||
      (item.status === "approved" &&
        item.requested_by_admin_id === identity.id),
  );
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={
            waiting.length
              ? `${waiting.length}টি অনুরোধ আপনার অপেক্ষায়`
              : "অনুমোদনের অনুরোধ"
          }
          className="relative grid size-10 place-items-center rounded-full text-navy hover:bg-paper"
        >
          <Bell className="size-5" />
          {waiting.length > 0 && (
            <span className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-loss px-1 text-xs font-semibold leading-5 text-white">
              {waiting.length}
            </span>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="admin-console z-50 w-80 max-w-[calc(100vw-1rem)] rounded-2xl border border-line bg-white p-2 shadow-xl"
        >
          <p className="px-2 pb-2 pt-1 font-semibold">আপনার অপেক্ষায়</p>
          {waiting.length === 0 ? (
            <p className="px-2 pb-3 text-sm text-muted">
              কোনো অনুরোধ আপনার সিদ্ধান্তের অপেক্ষায় নেই।
            </p>
          ) : (
            waiting.slice(0, 8).map((item) => (
              <DropdownMenu.Item key={item.id} asChild>
                <Link
                  href={approvalHref(item.action_type)}
                  className="block rounded-xl px-2 py-2 outline-none hover:bg-paper focus:bg-paper"
                >
                  <span className="block text-sm font-medium">
                    {approvalLabel(item.action_type)}
                  </span>
                  <span className="block text-xs text-muted">
                    {item.status === "approved"
                      ? "অনুমোদিত — এখন চালু করুন"
                      : "অনুমোদন দিন বা বাতিল করুন"}{" "}
                    · {formatRelative(item.created_at)}
                  </span>
                </Link>
              </DropdownMenu.Item>
            ))
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function ProfileMenu({
  identity,
  onLogout,
  loggingOut,
}: {
  identity: AdminIdentity;
  onLogout: () => void;
  loggingOut: boolean;
}) {
  const initials =
    identity.display_name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "A";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-paper"
          aria-label="প্রোফাইল মেনু"
        >
          <span className="grid size-8 place-items-center rounded-full bg-navy text-sm font-semibold text-white">
            {initials}
          </span>
          <span className="hidden max-w-36 truncate text-sm font-medium sm:block">
            {identity.display_name}
          </span>
          <ChevronDown className="hidden size-4 text-muted sm:block" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="admin-console z-50 w-64 rounded-2xl border border-line bg-white p-2 shadow-xl"
        >
          <div className="px-2 pb-2 pt-1">
            <p className="truncate font-semibold">{identity.display_name}</p>
            <p className="truncate text-sm text-muted">{identity.email}</p>
            <span className="mt-1 inline-block rounded-full bg-coin-soft px-2 text-xs font-medium leading-6 text-coin">
              {roleLabel(identity.role)}
            </span>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item asChild>
            <Link
              href="/admin/password"
              className="flex items-center gap-2 rounded-xl px-2 py-2 text-sm outline-none hover:bg-paper focus:bg-paper"
            >
              <KeyRound className="size-4" /> পাসওয়ার্ড বদলান
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item
            disabled={loggingOut}
            onSelect={onLogout}
            className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-2 text-sm text-loss outline-none hover:bg-loss-soft focus:bg-loss-soft"
          >
            <LogOut className="size-4" />{" "}
            {loggingOut ? "লগআউট হচ্ছে…" : "লগআউট"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** The four places operators open most, one tap away on a phone. */
const BOTTOM_BAR = ["/admin", "/admin/house-profit", "/admin/balance"];

function BottomBar({
  pathname,
  identity,
  onMenu,
}: {
  pathname: string;
  identity: AdminIdentity;
  onMenu: ReactNode;
}) {
  const items = ALL_ITEMS.filter(
    (item) =>
      BOTTOM_BAR.includes(item.href) &&
      hasAdminPermission(identity.role, item.permission),
  );
  return (
    <nav
      aria-label="দ্রুত মেনু"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul
        className="grid"
        style={{
          gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))`,
        }}
      >
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-0.5 text-xs",
                  active ? "font-semibold text-navy" : "text-muted",
                )}
              >
                <Icon className={cn("size-5", active && "text-coin")} />
                <span className="max-w-full truncate px-1">{label}</span>
              </Link>
            </li>
          );
        })}
        <li>{onMenu}</li>
      </ul>
    </nav>
  );
}

export function AdminShell({
  children,
  identity,
}: {
  children: ReactNode;
  identity: AdminIdentity;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const current = [...ALL_ITEMS]
    .reverse()
    .find((item) => isActive(pathname, item.href));

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await adminFetch("/session", { method: "DELETE" });
    } catch {
      // Cookies are cleared server-side either way.
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  }

  const mobileMenu = (
    <Sheet>
      <SheetTrigger asChild>
        <button
          type="button"
          className="flex h-14 w-full flex-col items-center justify-center gap-0.5 text-xs text-muted"
        >
          <Menu className="size-5" />
          সব মেনু
        </button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="admin-console flex w-72 flex-col gap-0 border-0 bg-navy p-0 text-white"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>অ্যাডমিন মেনু</SheetTitle>
          <SheetDescription>একটি পেজ বেছে নিন।</SheetDescription>
        </SheetHeader>
        <Brand />
        <div className="flex-1 overflow-y-auto pb-6 pt-2">
          <Navigation pathname={pathname} identity={identity} mobile />
        </div>
      </SheetContent>
    </Sheet>
  );

  return (
    <div className="min-h-dvh">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2"
      >
        মূল অংশে যান
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-navy lg:flex">
        <Brand />
        <div className="flex-1 overflow-y-auto pb-6 pt-2">
          <Navigation pathname={pathname} identity={identity} />
        </div>
      </aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-white/95 px-4 backdrop-blur md:px-8">
          <p className="min-w-0 flex-1 truncate text-base font-semibold">
            {current?.label ?? "অ্যাডমিন প্যানেল"}
          </p>
          <ApprovalsBell identity={identity} />
          <ProfileMenu
            identity={identity}
            onLogout={logout}
            loggingOut={loggingOut}
          />
        </header>
        <main
          id="admin-main"
          className="mx-auto w-full max-w-350 px-4 pb-24 pt-6 md:px-8 lg:pb-10"
        >
          {children}
        </main>
      </div>
      <BottomBar pathname={pathname} identity={identity} onMenu={mobileMenu} />
    </div>
  );
}
