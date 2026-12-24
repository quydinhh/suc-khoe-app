import { formatDayVi } from "@/lib/dates";

/** Shown over a half-filled form that still belongs to yesterday. */
export function NewDayNote({ day, onMoveOn }: { day: string; onMoveOn: () => void }) {
  return (
    <div role="status" className="flex flex-col gap-2 rounded-xl border border-intense/50 bg-intense/10 px-3 py-2 text-sm">
      <p>Đã sang ngày mới. Số bạn đang nhập là của {formatDayVi(day)}.</p>
      <button type="button" onClick={onMoveOn} className="h-11 rounded-xl border border-border bg-background font-medium">
        Bỏ và nhập cho hôm nay
      </button>
    </div>
  );
}
