"use client";

import { Suspense, useEffect, useRef, type ReactNode } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export type TabItem = { value: string; label: string; badge?: number | null; content: ReactNode };

function TabsView({ tabs, value, onChange }: { tabs: TabItem[]; value: string; onChange: (value: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  // On phones the tabs scroll sideways; keep the open one in view (without moving the page).
  useEffect(() => {
    const box = list.current;
    const tab = box?.querySelector<HTMLElement>('[data-state="active"]');
    if (box && tab) box.scrollLeft = tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2;
  }, [value]);

  return (
    <TabsPrimitive.Root value={value} onValueChange={onChange}>
      <TabsPrimitive.List
        ref={list}
        aria-label="পেজের অংশ"
        className="relative -mx-4 mb-5 flex gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-line px-4 sm:mx-0 sm:px-0"
      >
        {tabs.map((tab) => (
          <TabsPrimitive.Trigger
            key={tab.value}
            value={tab.value}
            className={cn(
              "relative -mb-px flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-2.5 text-[15px] font-medium text-muted",
              "hover:text-navy data-[state=active]:border-coin data-[state=active]:text-navy",
            )}
          >
            {tab.label}
            {tab.badge ? (
              <span className="rounded-full bg-loss px-1.5 text-xs font-semibold leading-5 text-white">{tab.badge}</span>
            ) : null}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {tabs.map((tab) => (
        <TabsPrimitive.Content key={tab.value} value={tab.value} className="outline-none">
          {tab.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}

function UrlSyncedTabs({ tabs, param }: { tabs: TabItem[]; param: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get(param);
  const value = tabs.some((tab) => tab.value === requested) ? requested! : tabs[0]!.value;
  const onChange = (next: string) => {
    const search = new URLSearchParams(params.toString());
    if (next === tabs[0]!.value) search.delete(param);
    else search.set(param, next);
    const query = search.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return <TabsView tabs={tabs} value={value} onChange={onChange} />;
}

/**
 * Tabs whose selection lives in the URL (?tab=…), so refresh, back and shared
 * links open the same tab.
 */
export function UrlTabs({ tabs, param = "tab" }: { tabs: TabItem[]; param?: string }) {
  return (
    <Suspense fallback={<TabsView tabs={tabs} value={tabs[0]!.value} onChange={() => undefined} />}>
      <UrlSyncedTabs tabs={tabs} param={param} />
    </Suspense>
  );
}
