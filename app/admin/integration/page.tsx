import type { Metadata } from "next";
import { IntegrationPortalView } from "@/components/integration/integration-portal-view";

export const metadata: Metadata = {
  title: "ইন্টিগ্রেশন গাইড | অ্যাডমিন প্যানেল",
  description:
    "হোস্ট অ্যাপের ডেভেলপারদের জন্য গেম যুক্ত করার গাইড: কয়েন সিঙ্ক, প্লেয়ার টোকেন আর মোবাইল কোড।",
};

export default function AdminIntegrationPage() {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
        <p className="font-semibold">এই পেজটি হোস্ট অ্যাপের ডেভেলপার টিমের জন্য</p>
        <p className="mt-1 text-sky-800">
          নিচের কোড ও API-এর বিবরণ ইচ্ছাকৃতভাবে ইংরেজিতে রাখা হয়েছে, যাতে ডেভেলপাররা সরাসরি কপি করে ব্যবহার করতে পারেন।
          এই লিংকটি আপনার অ্যাপের ডেভেলপারকে পাঠিয়ে দিন। অ্যাপ যুক্ত করা আর সংযোগ টেস্ট করার কাজ “প্ল্যাটফর্ম অ্যাপ” পেজ থেকে করুন।
        </p>
      </div>
      <IntegrationPortalView />
    </div>
  );
}
