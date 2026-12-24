import { TONE_CLASS } from "@/components/session-badge";
import { Card } from "@/components/ui";
import { SESSION_LABEL } from "@/lib/plan/sessions";
import type { Cycle } from "@/lib/training/cycle";
import { GUIDES, summarizeWeek, type Tone } from "@/lib/training/guides";
import { setDayOpen } from "./open-days";
import type { PlannerDay } from "./week-planner";

const TONES: { tone: Exclude<Tone, "rest">; label: string }[] = [
  { tone: "strength", label: "Sức mạnh" },
  { tone: "intense", label: "Cường độ cao" },
  { tone: "easy", label: "Nhẹ" },
];

/** Height of a day's bar. Rest keeps a sliver so the day is still visible. */
const BAR_HEIGHT = ["h-1.5", "h-6", "h-11", "h-16"] as const;

/** The week at a glance: how hard each day is and how much has been done. */
export function WeekOverview({ days, weekdays, cycle }: { days: PlannerDay[]; weekdays: readonly string[]; cycle: Cycle }) {
  const summary = summarizeWeek(days, cycle);
  const hours = Math.round((summary.minutes / 60) * 2) / 2;
  const facts = [
    { label: "Buổi tập", value: String(summary.sessions) },
    { label: "Đã xong", value: `${summary.done}/${summary.sessions}` },
    { label: "Tổng thời gian", value: `~${String(hours).replace(".", ",")} giờ` },
  ];

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="sr-only">Tổng quan tuần</h2>
      <dl className="grid grid-cols-3 gap-3">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs text-muted">{fact.label}</dt>
            <dd className="text-xl font-bold">{fact.value}</dd>
          </div>
        ))}
      </dl>

      <ol className="grid grid-cols-7 gap-1.5">
        {days.map((day, index) => {
          const guide = GUIDES[day.session];
          return (
            <li key={day.day}>
              <a
                href={`#day-${day.day}`}
                onClick={() => setDayOpen(day.day, true)}
                aria-label={`${weekdays[index]}: ${SESSION_LABEL[day.session]}${day.done ? ", đã tập" : ""}`}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="flex h-16 w-full items-end">
                  <span
                    className={`w-full rounded-md ${TONE_CLASS[guide.tone].bar} ${BAR_HEIGHT[guide.load]} ${
                      day.done || guide.tone === "rest" ? "" : "opacity-45"
                    }`}
                  />
                </span>
                <span
                  className={`flex h-6 w-full items-center justify-center rounded-md text-xs ${
                    day.isToday ? "bg-foreground font-bold text-background" : "text-muted"
                  }`}
                >
                  {weekdays[index]}
                </span>
              </a>
            </li>
          );
        })}
      </ol>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {TONES.map(({ tone, label }) => (
          <li key={tone} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${TONE_CLASS[tone].bar}`} aria-hidden="true" />
            {label}: {summary.byTone[tone]}
          </li>
        ))}
        <li>Cột đậm là đã tập</li>
      </ul>
    </Card>
  );
}
