import { addDays, daysBetween, formatClockLength, formatDayMonth, formatDayVi } from "@/lib/dates";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import type { Range } from "@/lib/training/usual";
import { daysMissing, formatBeats, formatChange, formatMinutes, formatMs, inRange, measureTrend, TREND_RANGES, type Point } from "@/lib/trends";

/** One of the numbers a morning brings that has a screen of its own. */
export type Measure = {
  title: string;
  /** In a sentence or next to a date. */
  text: (value: number) => string;
  /** As a large number, with `unit` beside it. */
  short: (value: number) => string;
  unit: string | null;
  /** Bars start at zero, for what adds up over a night. A line only shows ups and downs. */
  bars: boolean;
};

const rounded = (value: number) => String(Math.round(value));

export const MEASURES = {
  sleep: { title: "Giấc ngủ", text: formatMinutes, short: (value) => formatClockLength(Math.round(value)), unit: null, bars: true },
  hrv: { title: "HRV", text: formatMs, short: rounded, unit: "ms", bars: false },
  heart: { title: "Nhịp tim nghỉ", text: formatBeats, short: rounded, unit: "bpm", bars: false },
} as const satisfies Record<string, Measure>;

/** What an adult should sleep, in minutes (Hirshkowitz et al. 2015). */
export const ENOUGH_SLEEP: Range = { low: 7 * 60, high: 9 * 60 };

/** A value and its place: `slot` counts days from the left, or weeks in a longer range. */
export type ChartPoint = { slot: number; value: number; when: string; text: string };

export type Chart = {
  /** Of the range it covers. */
  label: string;
  bars: boolean;
  slots: number;
  /** Oldest first. Empty while there are too few values to say anything. */
  points: ChartPoint[];
  /** What is usual or enough, shaded behind the values. */
  band: Range | null;
  /** The lowest and highest value with room in it. */
  scale: Range;
  /** Lines across, with their value beside them. */
  marks: { value: number; text: string }[];
  /** Below the left end and the middle. The right end is today. */
  dates: [string, string];
  note: string;
  stats: { label: string; value: string }[];
};

/** A line stands for at least this share of its highest value, so a beat more does not look like twenty. */
const LEAST_SPAN = 0.2;
/** Room above and below a line, as a share of its height. */
const ROOM = 0.1;

function scaleOf(values: readonly number[], bars: boolean): Range {
  const high = Math.max(...values);
  if (bars) return { low: 0, high };
  const low = Math.min(...values);
  const missing = Math.max(0, high * LEAST_SPAN - (high - low)) / 2;
  const room = (high - low + 2 * missing) * ROOM;
  return { low: low - missing - room, high: high + missing + room };
}

/**
 * The last weeks of a measure in every range there is to choose from. `known` holds only the days that have it, oldest first.
 * `band` is about single mornings, so it is left out where a point is the average of a week, unless `always`.
 */
export function chartsOf(measure: Measure, known: readonly Point[], today: string, band: Range | null, always = false): Chart[] {
  return TREND_RANGES.map(({ weeks, label }, i) => {
    const days = weeks * DAYS_IN_WEEK;
    const byDay = i === 0;
    const trend = measureTrend(known, today, weeks);
    const slots = byDay ? days : weeks;
    const points = (trend?.line ?? []).map(({ day, value }) => {
      const ago = daysBetween(day, today);
      return {
        slot: slots - 1 - (byDay ? ago : ago / DAYS_IN_WEEK),
        value,
        when: byDay ? (ago === 0 ? "Hôm nay" : formatDayVi(day)) : `${formatDayMonth(addDays(day, 1 - DAYS_IN_WEEK))} – ${formatDayMonth(day)}`,
        text: measure.text(value),
      };
    });
    const shown = byDay || always ? band : null;
    const values = points.map(({ value }) => value);
    const scale = scaleOf([...(values.length > 0 ? values : [1]), ...(shown ? [shown.low, shown.high] : [])], measure.bars);
    const marks = shown ? [shown.high, shown.low] : values.length > 0 ? [Math.max(...values), Math.min(...values)] : [];
    const own = inRange(known, today, weeks).map(({ value }) => value);
    const short = known.length > 0 && daysBetween(known[0].day, today) < days - DAYS_IN_WEEK ? `Số liệu có từ ${formatDayMonth(known[0].day)}.` : null;
    return {
      label,
      bars: measure.bars,
      slots,
      points,
      band: shown,
      scale,
      marks: [...new Set(marks)].map((value) => ({ value, text: measure.short(value) })),
      dates: [formatDayMonth(addDays(today, 1 - days)), formatDayMonth(addDays(today, -Math.round(days / 2)))],
      note: [!trend ? `Cần thêm ${daysMissing(known, today, weeks)} sáng có số.` : trend.change === null ? `Tính ${trend.count} sáng có số.` : `${formatChange(trend.change, measure.text)}.`, short].filter(Boolean).join(" "),
      stats: trend
        ? [
            { label: "Thấp nhất", value: measure.short(Math.min(...own)) },
            { label: "Trung bình", value: measure.short(trend.average) },
            { label: "Cao nhất", value: measure.short(Math.max(...own)) },
          ]
        : [],
    };
  });
}
