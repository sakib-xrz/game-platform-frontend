"use client";

import type { ReactNode } from "react";
import { Calculator } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export type ExplainStep = { label: string; value: ReactNode; note?: ReactNode };

/**
 * "কীভাবে হিসাব হলো?" — a side drawer that walks through the exact numbers
 * behind a figure, step by step, in plain words.
 */
export function ExplainPanel({ title, intro, steps, footer, triggerLabel = "কীভাবে হিসাব হলো?" }: { title: string; intro?: ReactNode; steps: ExplainStep[]; footer?: ReactNode; triggerLabel?: string }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-coin hover:bg-coin-soft">
          <Calculator className="size-4" aria-hidden="true" />
          {triggerLabel}
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="admin-console w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="px-5 pt-5">
          <SheetTitle className="text-lg text-navy">{title}</SheetTitle>
          {intro && <SheetDescription className="text-[15px] leading-relaxed text-muted">{intro}</SheetDescription>}
        </SheetHeader>
        <ol className="space-y-3 px-5 pb-6">
          {steps.map((step, index) => (
            <li key={step.label} className="flex gap-3 rounded-xl border border-line p-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-paper text-sm font-semibold text-navy">{index + 1}</span>
              <div className="min-w-0">
                <div className="text-sm text-muted">{step.label}</div>
                <div className="font-semibold text-navy">{step.value}</div>
                {step.note && <div className="mt-0.5 text-sm leading-relaxed text-muted">{step.note}</div>}
              </div>
            </li>
          ))}
        </ol>
        {footer && <div className="border-t border-line px-5 py-4 text-sm leading-relaxed text-muted">{footer}</div>}
      </SheetContent>
    </Sheet>
  );
}
