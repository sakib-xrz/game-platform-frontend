"use client";

import { TimingFields } from "./game/round-timing";
import { defaultTiming } from "@/lib/round-timing";

import { adminErrorText } from "@/lib/admin-error-notify";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { CheckCircle2, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminClient } from "@/lib/admin-client";
import { sanitizeTeenPattiAdminConfigPayload } from "@/lib/admin-teen-patti-config-payload";
import type {
  CreateTeenPattiAdminConfigInput,
  TeenPattiConfigValidationPreview,
} from "@/types/admin";

export const TEEN_PATTI_MIN_RESULT_DURATION_MS = 5000;

function formatRakePercent(rakeBps: number) {
  return `${(rakeBps / 100).toFixed(2)}%`;
}

export const newTeenPattiConfigDefaults: CreateTeenPattiAdminConfigInput = {
  ...defaultTiming,
  min_bet: "10",
  max_single_bet: "10000",
  max_round_bet: "50000",
  rake_bps: 500,
  winner_payout_bps: 20000,
  notes: "",
  options: [
    {
      code: "DECK_A",
      name: "Hand 1",
      image_url: null,
      asset_id: null,
      display_order: 1,
      is_enabled: true,
    },
    {
      code: "DECK_B",
      name: "Hand 2",
      image_url: null,
      asset_id: null,
      display_order: 2,
      is_enabled: true,
    },
    {
      code: "DECK_C",
      name: "Hand 3",
      image_url: null,
      asset_id: null,
      display_order: 3,
      is_enabled: true,
    },
  ],
  chip_values: [10, 50, 100, 500, 1000, 5000].map((amount, index) => ({
    amount: String(amount),
    display_order: index + 1,
    is_enabled: true,
  })),
};

export function TeenPattiConfigEditor({
  initial,
  submitLabel,
  onSave,
  readOnly = false,
}: {
  initial: CreateTeenPattiAdminConfigInput;
  submitLabel: string;
  onSave: (payload: CreateTeenPattiAdminConfigInput) => Promise<void>;
  readOnly?: boolean;
}) {
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<CreateTeenPattiAdminConfigInput>({ defaultValues: initial });
  const deckFields = useFieldArray({ control, name: "options" });
  const chipFields = useFieldArray({ control, name: "chip_values" });
  const values = useWatch({ control }) as CreateTeenPattiAdminConfigInput;
  const [preview, setPreview] =
    useState<TeenPattiConfigValidationPreview | null>(null);
  const [error, setError] = useState("");

  async function validate(payload: CreateTeenPattiAdminConfigInput) {
    const result = await adminClient.teenPatti.validateConfig(
      sanitizeTeenPattiAdminConfigPayload(payload),
    );
    setPreview(result);
    return result;
  }

  async function submit(payload: CreateTeenPattiAdminConfigInput) {
    setError("");
    try {
      const sanitized = sanitizeTeenPattiAdminConfigPayload(payload);
      const result = await validate(sanitized);
      if (!result.valid) {
        setError(
          result.failures.length
            ? result.failures
                .map((failure) => `${failure.field}: ${failure.message}`)
                .join("; ")
            : "সেভ করার আগে সব ভুল ঠিক করুন।",
        );
        return;
      }
      await onSave(sanitized);
    } catch (reason) {
      setError(adminErrorText(reason));
    }
  }

  return (
    <form
      className="space-y-6"
      onSubmit={
        readOnly ? (event) => event.preventDefault() : handleSubmit(submit)
      }
    >
      {error && (
        <Alert variant="destructive">
          <AlertTitle>কনফিগ আটকে আছে</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>রাউন্ডের সময়, বেটের সীমা ও রেক</CardTitle>
          <CardDescription>
            সময়গুলো সেকেন্ডে। রেক bps-এ (৫০০ = ৫%)।
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <TimingFields initial={initial} readOnly={readOnly} minResult={TEEN_PATTI_MIN_RESULT_DURATION_MS / 1000} onChange={(name, ms) => setValue(name, ms, { shouldDirty: true })} />
      {(["min_bet", "max_single_bet", "max_round_bet"] as const).map(
            (name) => (
              <div className="space-y-2" key={name}>
                <Label htmlFor={name}>{name.replaceAll("_", " ")}</Label>
                <Input
                  id={name}
                  inputMode="numeric"
                  disabled={readOnly}
                  {...register(name)}
                />
              </div>
            ),
          )}
          <div className="space-y-2">
            <Label htmlFor="rake_bps">রেক (bps)</Label>
            <Input
              id="rake_bps"
              type="number"
              min={0}
              max={2000}
              disabled={readOnly}
              {...register("rake_bps", { valueAsNumber: true })}
            />
            <p className="text-xs text-slate-500">
              {Number.isFinite(values.rake_bps)
                ? formatRakePercent(values.rake_bps)
                : "0.00%"}{" "}
              পট থেকে কোম্পানির অংশ
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="winner_payout_bps">জয়ী পেআউট (bps)</Label>
            <Input
              id="winner_payout_bps"
              type="number"
              min={10001}
              max={30000}
              step={1}
              disabled={readOnly}
              {...register("winner_payout_bps", { valueAsNumber: true })}
            />
            <p className="text-xs text-slate-500">
              {Number.isFinite(values.winner_payout_bps)
                ? `${(values.winner_payout_bps / 10000).toFixed(2)}x`
                : "2.00x"}{" "}
              — জিতলে প্লেয়ার বেটের এত গুণ পাবে (20000 = 2x, সর্বোচ্চ 30000 = 3x)
            </p>
          </div>
          <div className="space-y-2 md:col-span-2 xl:col-span-4">
            <Label htmlFor="notes">নিজেদের নোট</Label>
            <Textarea
              id="notes"
              rows={3}
              disabled={readOnly}
              {...register("notes")}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>ডেক</CardTitle>
          <CardDescription>
            তিন পাত্তিতে ঠিক তিনটি ডেক চালু থাকতে হবে। সবচেয়ে ভালো হাতের ডেক জেতে।
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 xl:grid-cols-3">
          {deckFields.fields.map((field, index) => (
            <Card className="gap-4 bg-slate-50 py-4 shadow-none" key={field.id}>
              <CardHeader className="flex flex-row items-center justify-between px-4">
                <div>
                  <CardTitle className="text-base">ডেক {index + 1}</CardTitle>
                  <CardDescription>
                    {values.options?.[index]?.code || "সেট করা হয়নি"}
                  </CardDescription>
                </div>
                <Controller
                  control={control}
                  name={`options.${index}.is_enabled`}
                  render={({ field: enabled }) => (
                    <div className="flex items-center gap-2">
                      <Label htmlFor={`deck-${index}-enabled`}>চালু</Label>
                      <Switch
                        id={`deck-${index}-enabled`}
                        checked={enabled.value}
                        disabled={readOnly}
                        onCheckedChange={enabled.onChange}
                      />
                    </div>
                  )}
                />
              </CardHeader>
              <CardContent className="space-y-4 px-4">
                <input
                  type="hidden"
                  {...register(`options.${index}.asset_id`)}
                />
                <input
                  type="hidden"
                  {...register(`options.${index}.image_url`)}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>কোড</Label>
                    <Input
                      disabled={readOnly}
                      {...register(`options.${index}.code`)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>নাম</Label>
                    <Input
                      disabled={readOnly}
                      {...register(`options.${index}.name`)}
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>ক্রম</Label>
                    <Input
                      type="number"
                      disabled={readOnly}
                      {...register(`options.${index}.display_order`, {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>চিপের মান</CardTitle>
            <CardDescription>
              পাবলিশের পর প্লেয়ারের চিপ বাছাইয়ে এই মানগুলো দেখাবে।
            </CardDescription>
          </div>
          {!readOnly && (
            <Button
              type="button"
              variant="outline"
              disabled={chipFields.fields.length >= 12}
              onClick={() =>
                chipFields.append({
                  amount: "1000",
                  display_order: chipFields.fields.length + 1,
                  is_enabled: true,
                })
              }
            >
              <Plus /> চিপ যোগ করুন
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {chipFields.fields.map((field, index) => (
            <div
              className="grid items-end gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_160px_auto_auto]"
              key={field.id}
            >
              <div className="space-y-2">
                <Label>পরিমাণ</Label>
                <Input
                  inputMode="numeric"
                  disabled={readOnly}
                  {...register(`chip_values.${index}.amount`)}
                />
              </div>
              <div className="space-y-2">
                <Label>ক্রম</Label>
                <Input
                  type="number"
                  disabled={readOnly}
                  {...register(`chip_values.${index}.display_order`, {
                    valueAsNumber: true,
                  })}
                />
              </div>
              <Controller
                control={control}
                name={`chip_values.${index}.is_enabled`}
                render={({ field: enabled }) => (
                  <div className="flex h-9 items-center gap-2">
                    <Switch
                      checked={enabled.value}
                      disabled={readOnly}
                      onCheckedChange={enabled.onChange}
                    />
                    <Label>চালু</Label>
                  </div>
                )}
              />
              {!readOnly && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => chipFields.remove(index)}
                >
                  <Trash2 className="text-red-600" />
                  <span className="sr-only">চিপ সরান</span>
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>যাচাইয়ের ফলাফল</CardTitle>
          <CardDescription>
            {readOnly
              ? "এই কনফিগের রেক আর চালু ডেক।"
              : "সেভের আগে ডেক আর রেক যাচাই করুন।"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {preview ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">
                  রেক: {formatRakePercent(preview.rake_bps)}
                </Badge>
                <Badge variant="outline">
                  ডেক: {preview.decks.join(", ") || "নেই"}
                </Badge>
                <Badge variant={preview.valid ? "success" : "destructive"}>
                  {preview.valid ? "প্রস্তুত" : "আটকে আছে"}
                </Badge>
              </div>
              {preview.failures.length > 0 && (
                <Alert variant="destructive">
                  <AlertTitle>যাচাইয়ে ভুল</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc space-y-1 pl-4">
                      {preview.failures.map((failure) => (
                        <li key={`${failure.field}-${failure.message}`}>
                          {failure.field}: {failure.message}
                        </li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">
              {readOnly
                ? "শুধু দেখার মোডে যাচাই করা যায় না।"
                : "কনফিগ প্রস্তুত কিনা দেখতে “যাচাই করুন” চাপুন।"}
            </p>
          )}
          {!readOnly && (
            <>
              <Separator />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    void validate(sanitizeTeenPattiAdminConfigPayload(values))
                  }
                >
                  <CheckCircle2 /> যাচাই করুন
                </Button>
                <Button disabled={isSubmitting}>
                  {isSubmitting ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Save />
                  )}
                  {isSubmitting ? "Saving…" : submitLabel}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </form>
  );
}
