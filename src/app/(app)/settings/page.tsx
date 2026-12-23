import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { logout } from "@/lib/auth-actions";
import { requireOwner } from "@/lib/dal";
import { getPlanSettings } from "@/lib/plan/week";
import { getReminderHours } from "@/lib/push/store";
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

      <Card className="flex flex-col gap-2">
        <h2 className="font-semibold">Cài lên màn hình chính iPhone</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>Mở app này bằng Safari.</li>
          <li>Bấm nút Chia sẻ ở thanh dưới.</li>
          <li>Chọn “Thêm vào Màn hình chính”.</li>
        </ol>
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
