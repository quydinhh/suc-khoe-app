import type { Metadata } from "next";
import { Suspense } from "react";
import { ExportButton } from "@/components/export-button";
import { RowIcon, Rows } from "@/components/rows";
import { SheetRow } from "@/components/sheet";
import { Stage, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import { hasAnalysisKey } from "@/lib/analysis/key";
import { restingEnergy, WEIGHT_DAYS } from "@/lib/body";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayMonth, WEEKDAYS_SHORT } from "@/lib/dates";
import { lastExportDay } from "@/lib/export";
import { getPlanSettings } from "@/lib/plan/week";
import { getProfile, listWeights } from "@/lib/profile";
import { getReminderHours } from "@/lib/push/store";
import { today } from "@/lib/today";
import { ProfileForm } from "../profile/profile-form";
import { WeightRow } from "../profile/weight-row";
import { AnalysisKey } from "./analysis-key";
import { PasswordForm } from "./password-form";
import { PlanDefaultsForm } from "./plan-defaults-form";
import { ReminderRow } from "./reminder-row";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { title: "Cài đặt" };

const ICON = {
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20c.7-3.8 3.5-6 7.5-6s6.8 2.2 7.5 6",
  week: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  notes: "M5 5h14v11H10l-5 4z",
  data: "M12 4c4 0 7 1.2 7 2.7S16 9.4 12 9.4 5 8.2 5 6.7 8 4 12 4M5 6.7v10.6C5 18.8 8 20 12 20s7-1.2 7-2.7V6.7M5 12c0 1.5 3 2.7 7 2.7s7-1.2 7-2.7",
  account: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  weight: "M5 5h14v14H5zM9 9.5a4 4 0 0 1 6 0M12 12l1.2-2.5",
};

const number = new Intl.NumberFormat("vi-VN");

export default function SettingsPage() {
  return (
    <>
      <Stage>
        <StageTitle>Cài đặt</StageTitle>
      </Stage>
      <Suspense
        fallback={
          <div aria-busy="true" className="flex flex-col gap-3">
            {["h-28", "h-39", "h-26"].map((height) => (
              <div key={height} className={`animate-pulse rounded-[22px] bg-surface ${height}`} />
            ))}
          </div>
        }
      >
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  await requireOwner();
  const day = today();
  const [profile, weights, hours, plan, connected, exported] = await Promise.all([
    getProfile(),
    listWeights(addDays(day, -WEIGHT_DAYS)),
    getReminderHours(),
    getPlanSettings(),
    hasAnalysisKey(),
    lastExportDay(),
  ]);
  const weight = weights.at(-1);
  const { birthYear, heightCm, sex } = profile ?? {};
  const matches = plan.defaultFootballDays.map((weekday) => WEEKDAYS_SHORT[weekday]).join(", ");

  return (
    <>
      <Rows>
        <SheetRow sheet="Hồ sơ" title="Hồ sơ" icon={<RowIcon path={ICON.profile} />} note="Năm sinh, chiều cao, nhịp tim tối đa">
          <Card>
            <ProfileForm profile={profile} />
          </Card>
          {weight && birthYear && heightCm && sex ? (
            <p className="px-1 text-sm text-muted">Khi nghỉ hoàn toàn, cơ thể dùng khoảng {number.format(restingEnergy({ kg: weight.kg, birthYear, heightCm, sex }, day))} kcal mỗi ngày (ước tính).</p>
          ) : null}
        </SheetRow>
        <WeightRow today={day} weights={weights} icon={<RowIcon path={ICON.weight} />} />
      </Rows>

      <Rows>
        <ReminderRow hours={hours} />
        <SheetRow sheet="Lịch tuần mặc định" title="Lịch tuần mặc định" icon={<RowIcon path={ICON.week} />} value={matches ? `Đá banh ${matches}` : null}>
          <Card>
            <PlanDefaultsForm defaults={plan} />
          </Card>
        </SheetRow>
        <SheetRow sheet="Claude phân tích" title="Claude phân tích" icon={<RowIcon path={ICON.notes} />} value={connected ? "Đang bật" : "Chưa bật"}>
          <Card>
            <AnalysisKey connected={connected} />
          </Card>
        </SheetRow>
      </Rows>

      <Rows>
        <SheetRow sheet="Dữ liệu của bạn" title="Dữ liệu của bạn" icon={<RowIcon path={ICON.data} />} value={exported ? `Lần cuối ${formatDayMonth(exported)}` : "Chưa tải"}>
          <p className="px-1 text-sm text-muted">Hồ sơ, số liệu sáng, buổi tập và lịch trong một file. Không gồm mật khẩu và tab Coach.</p>
          <ExportButton />
        </SheetRow>
        <SheetRow sheet="Tài khoản" title="Tài khoản" icon={<RowIcon path={ICON.account} />} note="Đổi mật khẩu, đăng xuất">
          <PasswordForm />
          <SignOutButton />
        </SheetRow>
      </Rows>
    </>
  );
}
