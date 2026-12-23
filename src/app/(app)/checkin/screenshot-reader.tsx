import type { ReactNode } from "react";
import { PhotoButton } from "@/components/photo-button";
import { Card } from "@/components/ui";
import type { ScreenshotReadings } from "@/lib/watch/read-screenshots";

/** Picks Huawei Health screenshots and hands the numbers found in them to the form. */
export function ScreenshotReader({
  maxDay,
  summary,
  onRead,
  children,
}: {
  maxDay: string;
  summary: string[];
  onRead: (readings: ScreenshotReadings) => void;
  /** Shown under the result of the reading. */
  children?: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Nhập bằng ảnh Huawei Health</h2>
        <p className="text-sm text-muted">
          Chụp màn hình Chế độ Ngủ (cả phần cuộn xuống), Nhịp tim và thẻ Trạng thái sẵn sàng ở trang Hôm nay. Ảnh chia sẻ của trận bóng hoặc buổi chạy cũng chọn ở đây.
        </p>
      </div>
      <PhotoButton maxDay={maxDay} label={children ? "Chọn ảnh khác" : undefined} summary={summary} onRead={onRead} />
      {children}
      <p className="text-xs text-muted">Ảnh được đọc ngay trên điện thoại, không gửi đi đâu.</p>
    </Card>
  );
}
