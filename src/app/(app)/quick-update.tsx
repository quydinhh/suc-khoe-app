import Link from "next/link";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { Card } from "@/components/ui";
import type { CardioSession } from "@/lib/activity-form";

/** Asks for this morning's numbers: a picture, or the forms by hand. `workout` is today's match or run while nothing is recorded of it. */
export function QuickUpdate({ today, workout }: { today: string; workout: CardioSession | null }) {
  const later = workout ? (workout === "football" ? ", trận đấu khi đá xong" : ", buổi chạy khi chạy xong") : "";
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="mb-1 font-semibold">Cập nhật nhanh</h2>
      <PhotoInboxButton today={today} label="Chọn ảnh Huawei Health" />
      <div className="grid grid-cols-2 gap-2">
        <ManualLink href="/checkin">Nhập tay giấc ngủ</ManualLink>
        <ManualLink href="/activity">Nhập tay trận, chạy</ManualLink>
      </div>
      <p className="text-xs text-muted">Còn thiếu: giấc ngủ và điểm sẵn sàng{later}.</p>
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
