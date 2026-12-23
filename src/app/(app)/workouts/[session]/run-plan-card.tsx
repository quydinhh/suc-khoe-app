"use client";

import { useState } from "react";
import { Chevron } from "@/components/exercise";
import { PACE_COLOR } from "@/components/pace";
import { Card, PrimaryButton } from "@/components/ui";
import { startRun } from "@/lib/run-timer";
import { speak, unlockSound } from "@/lib/sound";
import { PULSE_LABEL, type Simulation } from "@/lib/training/conditioning";
import {
  formatLength,
  formatSpeed,
  PACES,
  PACE_TEXT,
  RUN_KINDS,
  RUN_TITLE,
  speedsFor,
  stagesFor,
  timeline,
  totalSeconds,
  type Pace,
  type RunKind,
  type Segment,
  type Speeds,
  type Stage,
} from "@/lib/training/run";

/** The treadmill run with the speed of every stretch, and the button that runs it live. */
export function RunPlanCard({ simulation, done, day, today }: { simulation: Simulation; done: boolean; day: string; today: string }) {
  const [kind, setKind] = useState<RunKind>(simulation.kind);
  const speeds = speedsFor(kind, simulation.burst);
  const stages = stagesFor(kind, simulation.short);
  const segments = timeline(stages);
  const minutes = Math.round(totalSeconds(segments) / 60);
  const used = PACES.filter((pace) => segments.some((segment) => segment.pace === pace));

  function start() {
    unlockSound();
    startRun({ day, kind, short: simulation.short, speeds });
    const first = segments[0].pace;
    speak(`Bắt đầu. ${PACE_TEXT[first].name}, ${formatSpeed(speeds[first])} ki lô mét giờ`);
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">
          {done ? "Lần sau" : "Bài chạy"}: {RUN_TITLE[kind]}, {minutes} phút
        </h2>
        <p className="text-sm text-muted">{simulation.reason}</p>
      </div>

      <div role="group" aria-label="Chọn bài chạy" className="grid grid-cols-2 gap-1 rounded-xl bg-background p-1">
        {RUN_KINDS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === kind}
            onClick={() => setKind(option)}
            className={`min-h-11 rounded-lg px-2 text-sm font-semibold ${option === kind ? "bg-surface shadow-sm" : "text-muted"}`}
          >
            {RUN_TITLE[option]}
            {option === simulation.kind ? <span className="block text-xs font-normal text-muted">Đề xuất</span> : null}
          </button>
        ))}
      </div>

      <SpeedTiles paces={used} speeds={speeds} />
      {!done && day === today ? (
        <div className="flex flex-col gap-2">
          <PrimaryButton type="button" onClick={start}>
            Bắt đầu chạy
          </PrimaryButton>
          <p className="text-center text-sm text-muted">App báo trước 6 giây khi đổi tốc độ.</p>
        </div>
      ) : null}

      <Profile segments={segments} speeds={speeds} />

      <details className="group/stages -mt-1">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
          Từng đoạn
          <Chevron className="group-open/stages:rotate-180" />
        </summary>
        <ol className="flex flex-col gap-3">
          {stages.map((stage, index) => (
            <li key={stage.title}>
              <StageRow stage={stage} speeds={speeds} sameAs={stages.slice(0, index).find((other) => other.parts === stage.parts)?.title} />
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

function SpeedTiles({ paces, speeds }: { paces: readonly Pace[]; speeds: Speeds }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {paces.map((pace) => (
        <div key={pace} className="flex flex-col rounded-xl bg-background p-3">
          <dt className="flex items-center gap-1.5 text-sm font-medium">
            <span className={`h-2.5 w-2.5 rounded-full ${PACE_COLOR[pace]}`} aria-hidden="true" />
            {PACE_TEXT[pace].name}
          </dt>
          <dd>
            <span className="text-3xl font-bold tabular-nums">{formatSpeed(speeds[pace])}</span> <span className="text-sm text-muted">km/h</span>
            <span className="block text-xs text-muted">{PACE_TEXT[pace].feel}</span>
          </dd>
        </div>
      ))}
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

function StageRow({ stage, speeds, sameAs }: { stage: Stage; speeds: Speeds; sameAs: string | undefined }) {
  return (
    <>
      <p className="flex items-baseline justify-between gap-3 text-sm font-semibold">
        {stage.title}
        {stage.rounds > 1 ? <span className="shrink-0 font-normal text-muted">lặp lại {stage.rounds} vòng</span> : null}
      </p>
      {sameAs ? (
        <p className="text-sm text-muted">Giống {sameAs}.</p>
      ) : (
        <ul className="divide-y divide-border">
          {stage.parts.map(({ pace, seconds }, index) => (
            <li key={index} className="flex items-center gap-2 py-2 text-sm">
              <span className={`h-2.5 w-2.5 rounded-full ${PACE_COLOR[pace]}`} aria-hidden="true" />
              <span className="flex-1">{PACE_TEXT[pace].name}</span>
              <span className="text-muted">{formatLength(seconds)}</span>
              <span className="w-20 text-right font-semibold tabular-nums">{formatSpeed(speeds[pace])} km/h</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
