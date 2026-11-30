"use client";

import { useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle, Loader2, Play, RefreshCw, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import type { PlatformAppRecord } from "@/types/admin";

interface WalletDiagnosticsModalProps {
  app: PlatformAppRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type TestReport = {
  overall_status: "SUCCESS" | "WARNING" | "FAILED";
  duration_ms: number;
  tests: Array<{
    name: string;
    endpoint: string;
    passed: boolean;
    status_code?: number;
    message: string;
    latency_ms: number;
  }>;
};

export function WalletDiagnosticsModal({
  app,
  open,
  onOpenChange,
}: WalletDiagnosticsModalProps) {
  const [running, setRunning] = useState(false);
  const [testUserId, setTestUserId] = useState("1");
  const [report, setReport] = useState<TestReport | null>(null);

  if (!app) return null;

  const runTest = async () => {
    setRunning(true);
    setReport(null);
    try {
      const targetUserId = testUserId.trim() || "1";
      const data = await adminClient.testPlatformAppWallet(app.id, targetUserId);
      setReport(data);
      if (data.overall_status === "SUCCESS") {
        toast.success("সব ইন্টিগ্রেশন টেস্ট সফল হয়েছে!");
      } else {
        toast.error("এক বা একাধিক টেস্ট ব্যর্থ হয়েছে — নিচের বিস্তারিত দেখুন");
      }
    } catch (err: unknown) {
      notifyAdminError(err);
    } finally {
      setRunning(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-3xl md:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Zap className="size-5 text-amber-500" />
            <DialogTitle>হোস্ট ওয়ালেট সংযোগ টেস্ট</DialogTitle>
          </div>
          <DialogDescription>
            <strong>{app.app_name}</strong>-এর হোস্ট ওয়ালেটের সাথে লাইভ সংযোগ আর সিগনেচার পরীক্ষা করা হচ্ছে।
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-2">
            <div className="font-mono space-y-1">
              <div><span className="text-slate-400">টার্গেট URL:</span> {app.wallet_base_url || "সেট করা হয়নি"}</div>
              <div><span className="text-slate-400">ওয়ালেট মোড:</span> {app.wallet_mode || "local"}</div>
            </div>
            <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
              <Label htmlFor="diag_user_id" className="text-xs font-semibold text-slate-700">
                টেস্ট প্লেয়ারের আইডি
              </Label>
              <div className="flex gap-2">
                <Input
                  id="diag_user_id"
                  value={testUserId}
                  onChange={(e) => setTestUserId(e.target.value)}
                  placeholder="যেমন: 1 বা diag_user_001"
                  className="h-11 text-xs font-mono bg-white"
                  disabled={running}
                />
                <Button
                  size="sm"
                  onClick={runTest}
                  disabled={running}
                  className="h-11 bg-indigo-600 hover:bg-indigo-700 text-xs shrink-0"
                >
                  {running ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : <Play className="size-3.5 mr-1.5" />}
                  {report ? "আবার টেস্ট করুন" : "টেস্ট শুরু করুন"}
                </Button>
              </div>
              <p className="text-[11px] text-slate-500">
                হোস্ট অ্যাপের একটি আসল ইউজার আইডি দিন (যেমন <code className="text-indigo-600 font-semibold">1</code>)। ইউজার না থাকলেও সঠিক সিগনেচারসহ 404 USER_NOT_FOUND এলে টেস্ট পাস ধরা হবে।
              </p>
            </div>
          </div>

          {!report && !running && (
            <div className="text-center py-6 space-y-2">
              <Zap className="mx-auto size-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">টেস্ট চালানোর জন্য প্রস্তুত</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                ব্যালান্স পড়া, সিগনেচার, সময়ের যাচাই আর লেনদেন খোঁজা — সব পরীক্ষা করা হবে।
              </p>
            </div>
          )}

          {running && (
            <div className="text-center py-10 space-y-3">
              <Loader2 className="mx-auto size-8 animate-spin text-indigo-600" />
              <p className="text-sm font-medium text-slate-700">হোস্ট ওয়ালেট পরীক্ষা হচ্ছে…</p>
            </div>
          )}

          {report && (
            <div className="space-y-3">
              <div
                className={`p-3 rounded-lg border flex items-center justify-between text-xs font-semibold ${
                  report.overall_status === "SUCCESS"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                <div className="flex items-center gap-2">
                  {report.overall_status === "SUCCESS" ? (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  ) : (
                    <XCircle className="size-4 text-red-600" />
                  )}
                  <span>Overall Status: {report.overall_status}</span>
                </div>
                <span>Total Latency: {report.duration_ms}ms</span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {report.tests.map((t, idx) => (
                  <div key={idx} className="p-3 text-xs flex items-start justify-between bg-white hover:bg-slate-50">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        {t.passed ? (
                          <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="size-4 text-red-500 shrink-0" />
                        )}
                        <strong className="font-semibold text-slate-900">{t.name}</strong>
                        <span className="font-mono text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                          {t.endpoint}
                        </span>
                      </div>
                      <p className={`pl-6 ${t.passed ? "text-slate-600" : "text-red-600 font-medium"}`}>
                        {t.message}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 pl-2">
                      {t.latency_ms}ms
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex items-center justify-between sm:justify-between">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            বন্ধ করুন
          </Button>
          {report && (
            <Button variant="outline" size="sm" onClick={runTest} disabled={running}>
              <RefreshCw className="size-3.5 mr-1.5" /> আবার টেস্ট
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
