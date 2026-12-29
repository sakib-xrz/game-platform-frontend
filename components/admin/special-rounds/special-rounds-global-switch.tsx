"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Power, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatDateTime } from "@/lib/admin-format";
import { permissionsFor } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";

/**
 * One switch for special rounds in every game (Greedy and Monk Wheel together).
 * Off = no special round anywhere from the next round; on = each game's own
 * special-round settings apply again.
 */
export function SpecialRoundsGlobalSwitch({ compact = false }: { compact?: boolean }) {
  const identity = useAdminIdentity();
  const canManage = permissionsFor(identity.role)["house_profit.manage"];
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const status = useQuery({ queryKey: ["special-rounds", "global"], queryFn: adminClient.specialRounds.globalSwitch, refetchInterval: 30_000 });

  const toggle = useMutation({
    mutationFn: (enabled: boolean) =>
      adminClient.specialRounds.setGlobalSwitch({ enabled, reason: reason.trim() || (enabled ? "স্পেশাল রাউন্ড চালু" : "স্পেশাল রাউন্ড বন্ধ") }),
    onSuccess: async (data) => {
      toast.success(data.enabled ? "স্পেশাল রাউন্ড চালু হয়েছে" : "স্পেশাল রাউন্ড বন্ধ হয়েছে", {
        description: data.enabled ? "পরের রাউন্ড থেকে প্রতিটা গেমের নিজের সেটিং অনুযায়ী স্পেশাল হবে।" : "পরের রাউন্ড থেকে কোনো গেমেই স্পেশাল রাউন্ড হবে না।",
      });
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["special-rounds"] });
    },
    onError: (error) => notifyAdminError(error, "বদলানো যায়নি"),
  });

  const enabled = status.data?.enabled ?? true;
  return (
    <div className={cn("rounded-2xl border p-4", enabled ? "border-ledger/40 bg-white" : "border-loss/50 bg-loss-soft/40")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Sparkles className={cn("mt-1 size-5", enabled ? "text-ledger" : "text-loss")} />
          <div>
            <h3 className="text-lg font-semibold">
              স্পেশাল রাউন্ড (সব গেম):{" "}
              {status.isLoading ? <Loader2 className="inline size-4 animate-spin" /> : enabled ? <span className="text-ledger">চালু</span> : <span className="text-loss">বন্ধ</span>}
            </h3>
            <p className="text-sm text-muted">
              {enabled
                ? "Greedy আর Monk Wheel, দুই গেমেই নিজের সেটিং অনুযায়ী স্পেশাল রাউন্ড হচ্ছে।"
                : "কোনো গেমেই স্পেশাল রাউন্ড হচ্ছে না; সব রাউন্ড সাধারণ রাউন্ড। গেমের নিজের সেটিং রাখা আছে, চালু করলে আবার কাজ করবে।"}
              {!compact && status.data?.updated_at ? ` · শেষ বদল: ${formatDateTime(status.data.updated_at)}` : ""}
            </p>
          </div>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            {!compact && (
              <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="কারণ (ঐচ্ছিক)" className="h-11 w-56" maxLength={500} />
            )}
            <button
              type="button"
              disabled={toggle.isPending || status.isLoading}
              onClick={() => toggle.mutate(!enabled)}
              className={cn("inline-flex h-11 items-center gap-2 rounded-xl px-5 font-medium text-white disabled:opacity-40", enabled ? "bg-loss" : "bg-ledger")}
            >
              {toggle.isPending ? <Loader2 className="size-4 animate-spin" /> : <Power className="size-4" />}
              {enabled ? "বন্ধ করুন" : "চালু করুন"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
