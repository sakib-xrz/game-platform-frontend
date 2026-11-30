"use client";

import { adminErrorText } from "@/lib/admin-error-notify";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { CheckCircle2, Loader2, Plus, Save, Trash2, Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminClient } from "@/lib/admin-client";
import { optionMath } from "@/lib/admin-explain";
import { sanitizeAdminConfigPayload } from "@/lib/admin-config-payload";
import type { ConfigValidationPreview } from "@/lib/admin-config-validation";
import type { CreateAdminConfigInput } from "@/types/admin";

const timingFields = [
  { name: "betting_duration_ms" as const, label: "বেটিং সময়", min: 3, max: 120 },
  { name: "lock_duration_ms" as const, label: "লক সময়", min: 0.25, max: 10 },
  { name: "drawing_duration_ms" as const, label: "ড্র সময়", min: 1, max: 30 },
  { name: "result_duration_ms" as const, label: "ফলাফল দেখানোর সময়", min: 1, max: 30 },
];

function secondsToMilliseconds(value: number) {
  return Math.round(value * 1000);
}

function formatSecondsFromMilliseconds(valueMs: number) {
  const seconds = valueMs / 1000;
  return Number.isInteger(seconds) ? String(seconds) : String(seconds);
}

function DurationSecondsField({ id, label, min, max, valueMs, disabled, onChangeMs }: { id: string; label: string; min: number; max: number; valueMs: number; disabled?: boolean; onChangeMs: (valueMs: number) => void }) {
  const [draft, setDraft] = useState(() => formatSecondsFromMilliseconds(valueMs));
  const committedMs = useRef(valueMs);

  useEffect(() => {
    if (committedMs.current !== valueMs) {
      committedMs.current = valueMs;
      setDraft(formatSecondsFromMilliseconds(valueMs));
    }
  }, [valueMs]);

  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><div className="relative"><Input id={id} type="text" inputMode="decimal" disabled={disabled} value={draft} className="pr-10" onChange={(event) => { const raw = event.target.value; if (raw !== "" && !/^\d*\.?\d*$/.test(raw)) return; setDraft(raw); if (raw === "" || raw === ".") return; const next = Number(raw); if (Number.isFinite(next)) { const ms = secondsToMilliseconds(next); committedMs.current = ms; onChangeMs(ms); } }} onBlur={() => { if (draft === "" || draft === ".") { setDraft(formatSecondsFromMilliseconds(valueMs)); return; } const next = Number(draft); if (!Number.isFinite(next)) { setDraft(formatSecondsFromMilliseconds(valueMs)); return; } const clamped = Math.min(max, Math.max(min, next)); const ms = secondsToMilliseconds(clamped); committedMs.current = ms; onChangeMs(ms); setDraft(formatSecondsFromMilliseconds(ms)); }} /><span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-500">সেকেন্ড</span></div></div>;
}

/** What the player game shows for an option that has no uploaded artwork. */
export type OptionFallbackArtwork = (option: { code: string; name: string }) => { art: ReactNode; label: string } | null;

export const newConfigDefaults: CreateAdminConfigInput = {
  betting_duration_ms: 10000, lock_duration_ms: 1000, drawing_duration_ms: 3000, result_duration_ms: 4000,
  min_bet: "10", max_single_bet: "10000", max_round_bet: "50000", notes: "",
  options: ["HOT_DOG", "KEBAB", "HAM", "STEAK", "CARROT", "CORN", "CABBAGE", "TOMATO"].map((code, index) => ({ code, name: code.replaceAll("_", " ").toLowerCase().replace(/^./, (value) => value.toUpperCase()), image_url: null, asset_id: null, display_order: index + 1, payout_numerator: ["4", "5", "6", "7", "8", "10", "15", "20"][index]!, payout_denominator: "1", probability_weight: "1", is_enabled: true })),
  chip_values: [10, 50, 100, 500].map((amount, index) => ({ amount: String(amount), display_order: index + 1, is_enabled: true })),
};

export function ConfigEditor({ initial, submitLabel, onSave, readOnly = false, validateConfig = adminClient.validateConfig, uploadAsset = adminClient.uploadAsset, gameLabel = "Greedy", lockOptionCodes = false, fallbackArtwork }: { initial: CreateAdminConfigInput; submitLabel: string; onSave: (payload: CreateAdminConfigInput) => Promise<void>; readOnly?: boolean; validateConfig?: (payload: CreateAdminConfigInput) => Promise<ConfigValidationPreview>; uploadAsset?: (file: File) => Promise<import("@/types/admin").AdminAsset>; gameLabel?: string; lockOptionCodes?: boolean; fallbackArtwork?: OptionFallbackArtwork }) {
  const { register, control, setValue, handleSubmit, formState: { isSubmitting } } = useForm<CreateAdminConfigInput>({ defaultValues: initial });
  const optionFields = useFieldArray({ control, name: "options" });
  const chipFields = useFieldArray({ control, name: "chip_values" });
  const values = useWatch({ control }) as CreateAdminConfigInput;
  const [preview, setPreview] = useState<ConfigValidationPreview | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState<number | null>(null);

  async function validate(payload: CreateAdminConfigInput) {
    const result = await validateConfig(sanitizeAdminConfigPayload(payload));
    setPreview(result);
    return result;
  }
  async function submit(payload: CreateAdminConfigInput) {
    setError("");
    try {
      const sanitized = sanitizeAdminConfigPayload(payload);
      const result = await validate(sanitized);
      if (!result.valid) {
        setError(result.failures.length ? result.failures.map((failure) => `${failure.field}: ${failure.message}`).join("; ") : "সেভ করার আগে সব ভুল ঠিক করুন।");
        return;
      }
      await onSave(sanitized);
    } catch (reason) {
      setError(adminErrorText(reason));
    }
  }
  async function upload(index: number, file?: File) { if (!file) return; setUploading(index); setError(""); try { const asset = await uploadAsset(file); setValue(`options.${index}.asset_id`, asset.id, { shouldDirty: true }); setValue(`options.${index}.image_url`, asset.cdn_url, { shouldDirty: true }); } catch (reason) { setError(adminErrorText(reason)); } finally { setUploading(null); } }

  return <form className="space-y-6" onSubmit={readOnly ? (event) => event.preventDefault() : handleSubmit(submit)}>
    {error && <Alert variant="destructive"><AlertTitle>কনফিগ আটকে আছে</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
    <Card><CardHeader><CardTitle>রাউন্ডের সময় ও বেটের সীমা</CardTitle><CardDescription>সময়গুলো সেকেন্ডে দেখানো। টাকার পরিমাণ পূর্ণ সংখ্যার কয়েনে দিন।</CardDescription></CardHeader><CardContent className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
      {timingFields.map(({ name, label, min, max }) => <Controller key={name} control={control} name={name} render={({ field }) => <DurationSecondsField id={name} label={label} min={min} max={max} disabled={readOnly} valueMs={field.value} onChangeMs={field.onChange} />} />)}
      {(["min_bet", "max_single_bet", "max_round_bet"] as const).map((name) => <div className="space-y-2" key={name}><Label htmlFor={name}>{name.replaceAll("_", " ")}</Label><Input id={name} inputMode="numeric" disabled={readOnly} {...register(name)} /></div>)}
      <div className="space-y-2 md:col-span-2 xl:col-span-4"><Label htmlFor="notes">নিজেদের নোট</Label><Textarea id="notes" rows={3} disabled={readOnly} {...register("notes")} /></div>
    </CardContent></Card>

    <Card><CardHeader><CardTitle>{gameLabel}-এর অপশন</CardTitle><CardDescription>প্রতিটি অপশনের সম্ভাবনা, পেআউট গুণক, ক্রম আর ছবি ঠিক করুন।</CardDescription></CardHeader><CardContent className="grid gap-4 xl:grid-cols-2">
      {optionFields.fields.map((field, index) => <Card className="gap-4 bg-slate-50 py-4 shadow-none" key={field.id}><CardHeader className="flex flex-row items-center justify-between px-4"><div><CardTitle className="text-base">অপশন {index + 1}</CardTitle><CardDescription>{values.options?.[index]?.code || "সেট করা হয়নি"}</CardDescription></div><Controller control={control} name={`options.${index}.is_enabled`} render={({ field: enabled }) => <div className="flex items-center gap-2"><Label htmlFor={`option-${index}-enabled`}>চালু</Label><Switch id={`option-${index}-enabled`} checked={enabled.value} disabled={readOnly} onCheckedChange={enabled.onChange} /></div>} /></CardHeader><CardContent className="space-y-4 px-4">
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3"><div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-lg font-bold text-slate-500">{(() => { const option = values.options?.[index]; const fallback = option && !option.image_url ? fallbackArtwork?.({ code: option.code || "", name: option.name || "" }) : null; return option?.image_url ? <Image className="size-full object-cover" src={option.image_url} alt="" width={56} height={56} unoptimized /> : fallback ? fallback.art : option?.code?.slice(0, 1); })()}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{values.options?.[index]?.name || "Unnamed option"}</p><p className="text-xs text-slate-500">{values.options?.[index]?.asset_id ? "Managed artwork connected" : (() => { const option = values.options?.[index]; const fallback = option ? fallbackArtwork?.({ code: option.code || "", name: option.name || "" }) : null; return fallback ? `গেমের ডিফল্ট ছবি ব্যবহার হচ্ছে · প্লেয়াররা দেখবে "${fallback.label}"` : "গেমের ডিফল্ট ছবি ব্যবহার হচ্ছে"; })()}</p></div>{!readOnly && <Button type="button" variant="outline" size="sm" asChild><label className="cursor-pointer"><Upload />{uploading === index ? "আপলোড হচ্ছে" : "ছবি আপলোড"}<input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading !== null} onChange={(event) => void upload(index, event.target.files?.[0])} /></label></Button>}</div>
        <input type="hidden" {...register(`options.${index}.asset_id`)} /><input type="hidden" {...register(`options.${index}.image_url`)} />
        <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label>কোড</Label><Input disabled={readOnly || lockOptionCodes} {...register(`options.${index}.code`)} /></div><div className="space-y-2"><Label>নাম</Label><Input disabled={readOnly} {...register(`options.${index}.name`)} /></div><div className="space-y-2"><Label>ক্রম</Label><Input type="number" disabled={readOnly} {...register(`options.${index}.display_order`, { valueAsNumber: true })} /></div><div className="space-y-2"><Label>সম্ভাবনার ওজন</Label><Input inputMode="numeric" disabled={readOnly} {...register(`options.${index}.probability_weight`)} /></div><div className="space-y-2"><Label>পেআউট গুণক (লব)</Label><Input inputMode="numeric" disabled={readOnly} {...register(`options.${index}.payout_numerator`)} /></div><div className="space-y-2"><Label>পেআউট গুণক (হর)</Label><Input inputMode="numeric" disabled={readOnly} {...register(`options.${index}.payout_denominator`)} /></div></div>
      </CardContent></Card>)}
    </CardContent></Card>

    <Card><CardHeader className="flex flex-row items-center justify-between"><div><CardTitle>চিপের মান</CardTitle><CardDescription>পাবলিশের পর প্লেয়ারের চিপ বাছাইয়ে এই মানগুলো দেখাবে।</CardDescription></div>{!readOnly && <Button type="button" variant="outline" disabled={chipFields.fields.length >= 12} onClick={() => chipFields.append({ amount: "1000", display_order: chipFields.fields.length + 1, is_enabled: true })}><Plus /> চিপ যোগ করুন</Button>}</CardHeader><CardContent className="space-y-3">{chipFields.fields.map((field, index) => <div className="grid items-end gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_160px_auto_auto]" key={field.id}><div className="space-y-2"><Label>পরিমাণ</Label><Input inputMode="numeric" disabled={readOnly} {...register(`chip_values.${index}.amount`)} /></div><div className="space-y-2"><Label>ক্রম</Label><Input type="number" disabled={readOnly} {...register(`chip_values.${index}.display_order`, { valueAsNumber: true })} /></div><Controller control={control} name={`chip_values.${index}.is_enabled`} render={({ field: enabled }) => <div className="flex h-11 items-center gap-2"><Switch checked={enabled.value} disabled={readOnly} onCheckedChange={enabled.onChange} /><Label>চালু</Label></div>} />{!readOnly && <Button type="button" variant="ghost" size="icon" onClick={() => chipFields.remove(index)}><Trash2 className="text-red-600" /><span className="sr-only">চিপ সরান</span></Button>}</div>)}</CardContent></Card>

    <LiveOptionMath options={values.options ?? []} /><Card><CardHeader><CardTitle>যাচাইয়ের ফলাফল</CardTitle><CardDescription>{readOnly ? "এই কনফিগে প্রতিটি অপশনের জেতার সম্ভাবনা আর ফেরতের হার।" : "সেভ করার আগে প্রতিটি অপশনের জেতার সম্ভাবনা আর ফেরত যাচাই করুন। প্রতিটি অপশন আলাদাভাবে যাচাই হয়।"}</CardDescription></CardHeader><CardContent className="space-y-4">{preview ? <><div className="flex flex-wrap gap-2"><Badge variant="outline">মোট ওজন: {preview.total_weight}</Badge><Badge variant={preview.valid ? "success" : "destructive"}>অপশনের সর্বোচ্চ ফেরত: {preview.theoretical_return_percent.toFixed(2)}%</Badge><Badge variant={preview.valid ? "success" : "destructive"}>{preview.valid ? "প্রস্তুত" : "আটকে আছে"}</Badge></div><div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">{preview.options.map((option) => <div className="rounded-lg border border-slate-200 p-3 text-xs" key={option.code}><p className="font-semibold">{option.code}</p><p className="mt-1 text-slate-500">{option.probability_percent.toFixed(2)}% জেতার সম্ভাবনা · {option.payout_contribution_percent.toFixed(2)}% ফেরত</p></div>)}</div>{preview.failures.length > 0 && <Alert variant="destructive"><AlertTitle>যাচাইয়ে ভুল</AlertTitle><AlertDescription><ul className="list-disc space-y-1 pl-4">{preview.failures.map((failure) => <li key={`${failure.field}-${failure.message}`}>{failure.field}: {failure.message}</li>)}</ul></AlertDescription></Alert>}</> : <p className="text-sm text-slate-500">{readOnly ? "শুধু দেখার মোডে যাচাই করা যায় না।" : "গেমের হিসাব দেখতে “যাচাই করুন” চাপুন।"}</p>}{!readOnly && <><Separator /><div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => void validate(sanitizeAdminConfigPayload(values))}><CheckCircle2 /> যাচাই করুন</Button><Button disabled={isSubmitting || uploading !== null}>{isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}{isSubmitting ? "Saving…" : submitLabel}</Button></div></>}</CardContent></Card>
  </form>;
}

/**
 * Natural odds of the options as they are typed, before profit steering:
 * chance of winning, the multiplier, and coins paid back per 100 bet. Any
 * option paying back more than 100 is blocked by the server, so it is
 * flagged here first.
 */
function LiveOptionMath({ options }: { options: CreateAdminConfigInput["options"] }) {
  const math = optionMath(options);
  if (!math.options.length) return null;
  return (
    <section aria-label="অপশনের হিসাব" className="rounded-2xl border border-line bg-white p-4">
      <h3 className="font-semibold text-navy">লেখার সাথে সাথে হিসাব</h3>
      <p className="mt-0.5 text-sm text-muted">প্রতিটি অপশনের জেতার সম্ভাবনা আর 100 কয়েন বেটে গড়ে কত ফেরত — লাভ নিয়ন্ত্রণের আগের স্বাভাবিক হিসাব। 100-এর বেশি হলে সার্ভার সেভ করতে দেবে না।</p>
      <ul className="mt-3 space-y-2">
        {math.options.map((option) => {
          const width = Math.min(100, option.returnPer100 / 1.5);
          const over = option.returnPer100 > 100;
          return (
            <li key={option.code} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-center gap-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)_14rem]">
              <span className="truncate font-medium">{option.code || "—"}</span>
              <span className="relative h-2.5 rounded-full bg-paper" aria-hidden="true">
                <span className={over ? "absolute inset-y-0 left-0 rounded-full bg-loss" : "absolute inset-y-0 left-0 rounded-full bg-ledger"} style={{ width: `${width}%` }} />
                <span className="absolute inset-y-[-3px] w-px bg-navy/40" style={{ left: `${100 / 1.5}%` }} />
              </span>
              <span className={over ? "col-span-2 font-medium text-loss sm:col-span-1" : "col-span-2 text-muted sm:col-span-1"}>
                {option.chancePct.toFixed(1)}% সম্ভাবনা · {Number(option.multiplier.toFixed(2))}x · 100-এ {option.returnPer100.toFixed(0)} ফেরত
              </span>
            </li>
          );
        })}
      </ul>
      {math.overLimit && <p role="alert" className="mt-3 rounded-lg bg-loss-soft p-2 text-sm text-loss">লাল অপশনগুলো খেলোয়াড়কে বেটের চেয়ে বেশি ফেরত দেয় — সম্ভাবনার ওজন কমান বা পেআউট গুণক কমান।</p>}
      <p className="mt-2 text-xs text-muted">দাগ = 100 কয়েন (সমান ফেরত)।</p>
    </section>
  );
}
