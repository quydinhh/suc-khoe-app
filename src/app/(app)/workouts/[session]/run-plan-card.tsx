"use client";

import { useRef, useState } from "react";
import { Chevron } from "@/components/exercise";
import { PACE_COLOR } from "@/components/pace";
import { Card, PrimaryButton } from "@/components/ui";
import { startRun } from "@/lib/run-timer";
import { speak, unlockSound } from "@/lib/sound";
import { PULSE_LABEL, type Simulation } from "@/lib/training/conditioning";
import {
  formatLength,
  formatSpeed,
  paceName,
  PACES,
  PACE_TEXT,
  RUN_KINDS,
  RUN_TEXT,
  speedsFor,
  stagesFor,
  timeline,
  totalSeconds,
  type Pace,
  type RunKind,
  type RunSize,
  type Segment,
  type Speeds,
  type Stage,
} from "@/lib/training/run";

/** The treadmill run with the speed of every stretch, and the button that runs it live. */
export function RunPlanCard({ simulation, done, day, today }: { simulation: Simulation; done: boolean; day: string; today: string }) {
  const [kind, setKind] = useState<RunKind>(simulation.kind);
  const others = useRef<HTMLDetailsElement>(null);
  const { size } = simulation;
  const speeds = speedsFor(kind, simulation.burst, size.incline);
  const stages = stagesFor(kind, size);
  const segments = timeline(stages);
  const used = PACES.filter((pace) => segments.some((segment) => segment.pace === pace));

  function start() {
    unlockSound();
    startRun({ day, kind, size, speeds });
    const first = segments[0].pace;
    speak(`Bắt đầu. ${paceName(kind, first)}, ${formatSpeed(speeds[first])} ki lô mét giờ`);
  }

  function choose(option: RunKind) {
    setKind(option);
    if (others.current) others.current.open = false;
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">
          {done ? "Lần sau" : "Bài chạy"}: {RUN_TEXT[kind].title}, {minutesOf(kind, size)} phút
        </h2>
        <p className="text-sm text-muted">{kind === simulation.kind ? simulation.reason : RUN_TEXT[kind].aim}</p>
      </div>

      {!done && day === today ? (
        <PrimaryButton type="button" onClick={start}>
          Bắt đầu chạy
        </PrimaryButton>
      ) : null}

      <details ref={others} className="group/others -my-2 rounded-xl">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
          Đổi bài khác
          <Chevron className="group-open/others:rotate-180" />
        </summary>
        <p className="mb-2 text-sm text-muted">Mỗi buổi chỉ chạy một bài.</p>
        <div role="group" aria-label="Chọn bài chạy" className="mb-2 flex flex-col gap-2">
          {RUN_KINDS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === kind}
              onClick={() => choose(option)}
              className={`rounded-xl border bg-background px-3 py-2.5 text-left ${option === kind ? "border-accent" : "border-transparent"}`}
            >
              <span className="flex items-baseline justify-between gap-3 font-semibold">
                {RUN_TEXT[option].title}
                <span className="shrink-0 text-sm font-normal text-muted">
                  {option === simulation.kind ? "Đề xuất, " : ""}
                  {minutesOf(option, size)} phút
                </span>
              </span>
              <span className="block text-sm text-muted">{RUN_TEXT[option].aim}</span>
            </button>
          ))}
        </div>
      </details>

      <SpeedTiles kind={kind} paces={used} speeds={speeds} incline={size.incline} />

      <Profile segments={segments} speeds={speeds} />

      <details className="group/stages -mt-1">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
          Từng đoạn
          <Chevron className="group-open/stages:rotate-180" />
        </summary>
        <ol className="flex flex-col gap-3">
          {stages.map((stage, index) => (
            <li key={stage.title}>
              <StageRow kind={kind} stage={stage} speeds={speeds} sameAs={stages.slice(0, index).find((other) => other.parts === stage.parts)?.title} />
            </li>
          ))}
        </ol>
      </details>

      {simulation.pulse ? (
        <p className="flex items-baseline justify-between gap-3 rounded-xl bg-background px-3 py-2.5 text-sm">
          <span className="text-muted">{PULSE_LABEL[kind]}</span>
          <span className="font-semibold">{simulation.pulse[kind]}</span>
        </p>
      ) : null}
    </Card>
  );
}

function minutesOf(kind: RunKind, size: RunSize): number {
  return Math.round(totalSeconds(timeline(stagesFor(kind, size))) / 60);
}

function SpeedTiles({ kind, paces, speeds, incline }: { kind: RunKind; paces: readonly Pace[]; speeds: Speeds; incline: number }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {paces.map((pace) => (
        <div key={pace} className="flex flex-col rounded-xl bg-background p-3">
          <dt className="flex items-center gap-1.5 text-sm font-medium">
            <span className={`h-2.5 w-2.5 rounded-full ${PACE_COLOR[pace]}`} aria-hidden="true" />
            {paceName(kind, pace)}
          </dt>
          <dd>
            <span className="text-3xl font-bold tabular-nums">{formatSpeed(speeds[pace])}</span> <span className="text-sm text-muted">km/h</span>
            <span className="block text-xs text-muted">{PACE_TEXT[pace].feel}</span>
          </dd>
        </div>
      ))}
      {kind === "hill" ? (
        <div className="flex flex-col rounded-xl bg-background p-3">
          <dt className="text-sm font-medium">Độ dốc</dt>
          <dd>
            <span className="text-3xl font-bold tabular-nums">{incline}</span> <span className="text-sm text-muted">%</span>
            <span className="block text-xs text-muted">Chỉnh lúc đang đi bộ</span>
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

/** The whole run as bars: width is time, height is speed. The list below says the same in words. */
function Profile({ segments, speeds }: { segments: readonly Segment[]; speeds: Speeds }) {
  const top = Math.max(...segments.map(({ pace }) => speeds[pace]));
  return (
    <div className="flex h-16 items-end gap-px" aria-hidden="true">
      {segments.map(({ pace, seconds, startsAt }) => (
        <span
          key={startsAt}
          className={`min-w-0 rounded-t-xs ${PACE_COLOR[pace]}`}
          style={{ flexGrow: seconds, flexBasis: 0, height: `${(speeds[pace] / top) * 100}%` }}
        />
      ))}
    </div>
  );
}

function StageRow({ kind, stage, speeds, sameAs }: { kind: RunKind; stage: Stage; speeds: Speeds; sameAs: string | undefined }) {
  const notes = [kind === "hill" ? `dốc ${stage.incline}%` : null, stage.rounds > 1 ? `lặp lại ${stage.rounds} vòng` : null].filter(Boolean);
  return (
    <>
      <p className="flex items-baseline justify-between gap-3 text-sm font-semibold">
        {stage.title}
        {notes.length > 0 ? <span className="shrink-0 font-normal text-muted">{notes.join(", ")}</span> : null}
      </p>
      {sameAs ? (
        <p className="text-sm text-muted">Giống {sameAs}.</p>
      ) : (
        <ul className="divide-y divide-border">
          {stage.parts.map(({ pace, seconds }, index) => (
            <li key={index} className="flex items-center gap-2 py-2 text-sm">
              <span className={`h-2.5 w-2.5 rounded-full ${PACE_COLOR[pace]}`} aria-hidden="true" />
              <span className="flex-1">{paceName(kind, pace)}</span>
              <span className="text-muted">{formatLength(seconds)}</span>
              <span className="w-20 text-right font-semibold tabular-nums">{formatSpeed(speeds[pace])} km/h</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
