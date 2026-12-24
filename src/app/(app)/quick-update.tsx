import Link from "next/link";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { Card } from "@/components/ui";
import type { CardioSession } from "@/lib/activity-form";

/** What is still missing for today, in words. Empty once the day is complete. */
export function missingToday({
  needsNumbers,
  workout,
}: {
  needsNumbers: boolean;
  /** Today's match or run while nothing is recorded of it. */
  workout: CardioSession | null;
}): string[] {
  return [
    needsNumbers ? "giấc ngủ và điểm sẵn sàng" : null,
    workout ? (workout === "football" ? "trận đấu khi đá xong" : "buổi chạy khi chạy xong") : null,
  ].filter((item) => item !== null);
}

/** The one place to enter numbers: a picture, or the forms by hand. Always there, for a match nobody planned too. */
export function QuickUpdate({ today, missing }: { today: string; missing: string[] }) {
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="mb-1 font-semibold">{missing.length > 0 ? "Cập nhật nhanh" : "Thêm số liệu"}</h2>
      <PhotoInboxButton today={today} label="Chọn ảnh Huawei Health" />
      <div className="grid grid-cols-2 gap-2">
        <ManualLink href="/checkin">Nhập tay giấc ngủ</ManualLink>
        <ManualLink href="/activity">Nhập tay trận, chạy</ManualLink>
      </div>
      {missing.length > 0 ? <p className="text-xs text-muted">Còn thiếu: {missing.join(", ")}.</p> : null}
    </Card>
  );
}

function ManualLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-2 text-center text-sm font-medium active:opacity-80"
    >
      {children}
    </Link>
  );
}
