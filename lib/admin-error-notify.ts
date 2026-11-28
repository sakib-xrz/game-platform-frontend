"use client";

import { toast } from "sonner";
import { AdminRequestError } from "@/lib/admin-client";
import { adminErrorInfo, adminFieldLabel, type AdminErrorInfo } from "@/lib/admin-errors-bn";

export type DescribedAdminError = AdminErrorInfo & {
  code: string;
  requestId?: string;
  /** Bangla field label -> problems, for validation errors. */
  fields: Array<{ path: string; label: string; messages: string[] }>;
  rawMessage?: string;
};

/** Turn any thrown value into a Bangla explanation the admin can act on. */
export const describeAdminError = (error: unknown): DescribedAdminError => {
  if (error instanceof AdminRequestError) {
    return {
      ...error.info,
      code: error.code,
      requestId: error.requestId,
      rawMessage: error.rawMessage,
      fields: Object.entries(error.fields ?? {}).map(([path, messages]) => ({ path, label: adminFieldLabel(path), messages })),
    };
  }
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const code = offline ? "NETWORK_ERROR" : "SERVER_ERROR";
  return {
    ...adminErrorInfo(code),
    code,
    rawMessage: error instanceof Error ? error.message : undefined,
    fields: [],
  };
};

/** Field path -> first problem, so forms can show it next to the input. */
export const adminFieldErrors = (error: unknown): Record<string, string> => {
  if (!(error instanceof AdminRequestError) || !error.fields) return {};
  const result: Record<string, string> = {};
  for (const [path, messages] of Object.entries(error.fields)) {
    const key = path.split(".").pop() ?? path;
    result[key] = messages[0] ?? "";
  }
  return result;
};

/** Bangla toast: what happened + what to do now (+ request id for support). */
export const notifyAdminError = (error: unknown, context?: string) => {
  const info = describeAdminError(error);
  const fieldHint = info.fields.length ? ` ভুল ঘর: ${info.fields.map((field) => field.label).join(", ")}।` : "";
  toast.error(context ? `${context}: ${info.title}` : info.title, {
    description: `${info.detail} ${info.next}${fieldHint}${info.requestId ? ` (রিকোয়েস্ট আইডি: ${info.requestId})` : ""}`,
    duration: info.action === "fix_input" ? 8000 : 6000,
  });
};

/** One-line Bangla text for inline form errors. */
export const adminErrorText = (error: unknown): string => {
  const info = describeAdminError(error);
  const fields = info.fields.map((field) => `${field.label}: ${field.messages.join(", ")}`).join("; ");
  return `${info.title} — ${info.next}${fields ? ` (${fields})` : ""}${info.requestId ? ` [রিকোয়েস্ট আইডি: ${info.requestId}]` : ""}`;
};
