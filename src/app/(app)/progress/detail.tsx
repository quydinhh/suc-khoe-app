import type { ReactNode } from "react";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { Row, RowLink, Rows } from "@/components/rows";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { openedFrom } from "@/components/tabs";
import { TrendChart } from "@/components/trend-chart";
import { Card } from "@/components/ui";
import { MEASURES } from "@/lib/charts";
import { formatDayVi } from "@/lib/dates";
import type { Range } from "@/lib/training/usual";
import { chartsFor, type MeasureName, type Mornings } from "./mornings";

/** Mornings listed below the chart. */
const LISTED = 7;

/** One number of the morning: what it is now, how it went, and the last mornings one by one. */
export function MeasureDetail({
  name,
  mornings,
  back,
  side,
  under,
  children,
}: {
  name: MeasureName;
  mornings: Mornings;
  /** Of the address: the screen this one was opened from. */
  back: unknown;
  /** Next to the large number, while there is one. */
  side: ReactNode;
  under?: ReactNode;
  /** Between the chart and the last mornings. */
  children?: ReactNode;
}) {
  const { title, short, unit, text } = MEASURES[name];
  const { value, known } = mornings.of(name);
  return (
    <>
      <Stage opened>
        <StageBar back={openedFrom(back, { href: "/progress", label: "Tiến bộ" })} />
        <StageTitle>{title}</StageTitle>
        <div className="mt-2 flex items-end justify-between gap-3">
          <p className={`-ml-0.5 text-[5.5rem] leading-18 tracking-[-0.02em] whitespace-nowrap display ${value === null ? "text-muted" : "text-accent"}`}>
            {value === null ? "–" : short(value)}
            {unit && value !== null ? <span className="font-sans text-lg font-semibold tracking-normal text-muted"> {unit}</span> : null}
          </p>
          <div className="text-right text-sm">{value === null ? "Chưa có số hôm nay" : side}</div>
        </div>
        {value === null ? null : under}
      </Stage>
      {value === null ? (
        <Card>
          <PhotoInboxButton today={mornings.day} label="Chọn ảnh Huawei Health" look="wide" />
        </Card>
      ) : null}
      <TrendChart title={title} charts={chartsFor(name, mornings)} />
      {children}
      <Rows className="empty:hidden">
        {known
          .slice(-LISTED)
          .reverse()
          .map(({ day, value }) => (
            <RowLink key={day} href={`/checkin?day=${day}`} title={day === mornings.day ? "Hôm nay" : formatDayVi(day)} value={text(value)} />
          ))}
      </Rows>
    </>
  );
}

/** Where a value lies in what is usual, in words. */
export function UsualNote({ value, usual }: { value: number | null; usual: Range | null }) {
  if (value === null) return null;
  if (usual === null) return "Chưa đủ số để biết mức thường";
  return (
    <>
      {value < usual.low ? "Dưới mức thường" : value > usual.high ? "Trên mức thường" : "Trong mức thường"}
      <span className="block font-semibold tabular-nums">
        {usual.low}–{usual.high}
      </span>
    </>
  );
}

/** The same as a mark on a scale, with what is usual in the middle half. */
export function UsualScale({ value, usual }: { value: number | null; usual: Range | null }) {
  if (value === null || usual === null) return null;
  const width = usual.high - usual.low || 1;
  const at = Math.min(98, Math.max(2, 25 + ((value - usual.low) / width) * 50));
  return (
    <div aria-hidden="true" className="relative mt-5 h-1.5 rounded-full bg-border">
      <span className="absolute inset-y-0 left-1/4 w-1/2 rounded-full bg-accent/55" />
      <span className="absolute top-1/2 h-3.5 w-3.5 -translate-1/2 rounded-full border-2 border-stage bg-foreground" style={{ left: `${at}%` }} />
    </div>
  );
}

/** Rows for the numbers that are known. */
export function KnownRows({ rows }: { rows: readonly { title: string; note?: string; value: string | null }[] }) {
  return (
    <Rows className="empty:hidden">
      {rows.map(({ value, ...row }) => (value === null ? null : <Row key={row.title} {...row} value={value} />))}
    </Rows>
  );
}
