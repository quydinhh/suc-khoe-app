"use client";

import Link from "next/link";
import { SessionGlyph } from "@/components/session-badge";
import { WEEKDAYS_SHORT } from "@/lib/dates";
import { SESSION_LABEL } from "@/lib/plan/sessions";
import { GUIDES } from "@/lib/training/guides";
import { setDayOpen } from "./open-days";
import type { PlannerDay } from "./week-planner";

/** Height of a day's bar, by how hard it is. Rest keeps a sliver so the day is still visible. */
const BAR_HEIGHT = ["h-1", "h-5", "h-10", "h-14"] as const;

/** The week at a glance: what each day is and how hard. A tap opens the day in the list below. */
export function WeekOverview({ days }: { days: PlannerDay[] }) {
  return (
    <ol className="mt-3.5 grid grid-cols-7 gap-1.5" aria-label="Tổng quan tuần">
      {days.map((day, index) => {
        const { load } = GUIDES[day.session];
        return (
          <li key={day.day}>
            <Link
              href={`#day-${day.day}`}
              replace
              onClick={() => setDayOpen(day.day, true)}
              aria-label={`${WEEKDAYS_SHORT[index]}: ${SESSION_LABEL[day.session]}${day.done ? ", đã tập" : ""}`}
              aria-current={day.isToday ? "date" : undefined}
              className={`flex h-27 flex-col items-center justify-end gap-1.5 text-sm ${day.isToday ? "font-bold" : "text-muted"}`}
            >
              <SessionGlyph session={day.session} className="h-5 w-5" />
              <span className={`w-full rounded-[9px] ${BAR_HEIGHT[load]} ${day.done ? "bg-accent" : day.isToday ? "bg-action" : "bg-border"}`} />
              {WEEKDAYS_SHORT[index]}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
