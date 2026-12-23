import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { hasAnalysisKey } from "@/lib/analysis/key";
import { logout } from "@/lib/auth-actions";
import { requireOwner } from "@/lib/dal";
import { getPlanSettings } from "@/lib/plan/week";
import { getReminderHours } from "@/lib/push/store";
import { AnalysisKey } from "./analysis-key";
import { PlanDefaultsForm } from "./plan-defaults-form";
import { ReminderSettings } from "./reminder-settings";

export const metadata: Metadata = { title: "Cài đặt" };

export default function SettingsPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Cài đặt</h1>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold">Nhắc nhở</h2>
        <Suspense fallback={<div aria-busy="true" className="h-72 animate-pulse rounded-xl bg-background" />}>
          <Reminders />
        </Suspense>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold">Lịch tuần mặc định</h2>
        <Suspense fallback={<div aria-busy="true" className="h-72 animate-pulse rounded-xl bg-background" />}>
          <PlanDefaults />
        </Suspense>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">Claude phân tích</h2>
        <Suspense fallback={<div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-background" />}>
          <ClaudeConnection />
        </Suspense>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">Tài khoản</h2>
        <form action={logout}>
          <button type="submit" className="h-12 w-full rounded-xl border border-border font-semibold text-danger active:opacity-80">
            Đăng xuất
          </button>
        </form>
      </Card>
    </>
  );
}

async function Reminders() {
  await requireOwner();
  return <ReminderSettings hours={await getReminderHours()} />;
}

async function PlanDefaults() {
  await requireOwner();
  const defaults = await getPlanSettings();
  return <PlanDefaultsForm defaults={defaults} />;
}

async function ClaudeConnection() {
  await requireOwner();
  return <AnalysisKey connected={await hasAnalysisKey()} />;
}
