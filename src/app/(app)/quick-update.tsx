import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { Card } from "@/components/ui";
import type { CardioSession } from "@/lib/activity-form";

/** What is still missing for today, a picture away. Gone once the day is complete. */
export function QuickUpdate({
  today,
  needsNumbers,
  workout,
}: {
  today: string;
  needsNumbers: boolean;
  /** Today's match or run while nothing is recorded of it. */
  workout: CardioSession | null;
}) {
  const wanted = [
    needsNumbers ? "giấc ngủ và điểm sẵn sàng" : null,
    workout ? (workout === "football" ? "trận đấu khi đá xong" : "buổi chạy khi chạy xong") : null,
  ].filter((item) => item !== null);
  if (wanted.length === 0) return null;

  return (
    <Card className="flex flex-col gap-2">
      <h2 className="mb-1 font-semibold">Cập nhật nhanh</h2>
      <PhotoInboxButton today={today} label="Chọn ảnh Huawei Health" />
      <p className="text-xs text-muted">Còn thiếu: {wanted.join(", ")}.</p>
    </Card>
  );
}
