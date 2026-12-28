"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { Dock } from "@/components/dock";
import { SessionScene } from "@/components/figure";
import { Fold, Row, Rows } from "@/components/rows";
import { minutesOf, PaceDot, RunProfile, SpeedTable } from "@/components/run-profile";
import { Stage, StageTitle } from "@/components/stage";
import { Card, PrimaryButton } from "@/components/ui";
import { startRun } from "@/lib/run-timer";
import { speak, unlockSound } from "@/lib/sound";
import { PULSE_LABEL, type Simulation } from "@/lib/training/conditioning";
import {
  formatLength,
  formatSpeed,
  paceName,
  RUN_KINDS,
  RUN_TEXT,
  speedsFor,
  stagesFor,
  timeline,
  type RunKind,
  type Segment,
  type Speeds,
  type Stage as RunStage,
} from "@/lib/training/run";

type Chosen = { kind: RunKind; speeds: Speeds; stages: readonly RunStage[]; segments: readonly Segment[] };

function useChosenRun({ kind: proposed, burst, size }: Simulation): [Chosen, (kind: RunKind) => void] {
  const [kind, setKind] = useState(proposed);
  const stages = stagesFor(kind, size);
  return [{ kind, speeds: speedsFor(kind, burst, size.incline), stages, segments: timeline(stages) }, setKind];
}

/** The screen before a treadmill run. `top` is the way back and the day. */
export function RunPage({
  simulation,
  day,
  starts,
  top,
  advice,
  children,
}: {
  simulation: Simulation;
  day: string;
  /** Whether it can be run now. */
  starts: boolean;
  top: ReactNode;
  advice: ReactNode;
  children: ReactNode;
}) {
  const [run, choose] = useChosenRun(simulation);
  const { kind, speeds, segments } = run;
  const { size } = simulation;

  function start() {
    unlockSound();
    startRun({ day, kind, size, speeds });
    const first = segments[0].pace;
    speak(`Bắt đầu. ${paceName(kind, first)}, ${formatSpeed(speeds[first])} ki lô mét giờ`);
  }

  return (
    <>
      <Stage opened>
        {top}
        <SessionScene session="match_sim">
          <StageTitle as="h2">{RUN_TEXT[kind].title}</StageTitle>
          <p className="mt-1">{minutesOf(kind, size)} phút</p>
          <p className="text-sm text-muted">{kind === simulation.kind ? simulation.reason : RUN_TEXT[kind].aim}</p>
        </SessionScene>
        <div className="mt-2 empty:hidden">{advice}</div>
        <RunProfile segments={segments} speeds={speeds} className="mt-4 h-18" />
      </Stage>
      <RunDetails simulation={simulation} run={run} onChoose={choose} />
      {children}
      {starts ? (
        <Dock label="Bài chạy">
          <PrimaryButton type="button" onClick={start}>
            Bắt đầu chạy
          </PrimaryButton>
        </Dock>
      ) : null}
    </>
  );
}

/** What to run the next time, below the result of a run. */
export function NextRun({ simulation }: { simulation: Simulation }) {
  const [run, choose] = useChosenRun(simulation);
  const { kind, speeds, segments } = run;
  return (
    <>
      <div className="px-1 pt-2">
        <h2 className="font-semibold">
          Lần sau: {RUN_TEXT[kind].title}, {minutesOf(kind, simulation.size)} phút
        </h2>
        <p className="text-sm text-muted">{kind === simulation.kind ? simulation.reason : RUN_TEXT[kind].aim}</p>
        <RunProfile segments={segments} speeds={speeds} className="mt-3 h-16" />
      </div>
      <RunDetails simulation={simulation} run={run} onChoose={choose} />
    </>
  );
}

function RunDetails({ simulation, run: { kind, speeds, stages, segments }, onChoose }: { simulation: Simulation; run: Chosen; onChoose: (kind: RunKind) => void }) {
  const { size, pulse } = simulation;

  function choose(event: MouseEvent<HTMLButtonElement>, option: RunKind) {
    onChoose(option);
    event.currentTarget.closest("details")?.removeAttribute("open");
  }

  return (
    <>
      <Card>
        <SpeedTable kind={kind} segments={segments} speeds={speeds} incline={size.incline} />
      </Card>
      <Rows>
        {pulse ? <Row title={PULSE_LABEL[kind]} value={pulse[kind]} /> : null}
        <Fold title="Đổi bài khác" note="Mỗi buổi chỉ chạy một bài.">
          <div role="group" aria-label="Chọn bài chạy" className="flex flex-col gap-2">
            {RUN_KINDS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={option === kind}
                onClick={(event) => choose(event, option)}
                className={`rounded-2xl border-2 bg-fill px-3.5 py-2.5 text-left ${option === kind ? "border-accent" : "border-transparent"}`}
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
        </Fold>
        <Fold title="Từng đoạn">
          <ol className="flex flex-col gap-3">
            {stages.map((stage, index) => (
              <li key={stage.title}>
                <StageRow kind={kind} stage={stage} speeds={speeds} sameAs={stages.slice(0, index).find((other) => other.parts === stage.parts)?.title} />
              </li>
            ))}
          </ol>
        </Fold>
      </Rows>
    </>
  );
}

function StageRow({ kind, stage, speeds, sameAs }: { kind: RunKind; stage: RunStage; speeds: Speeds; sameAs: string | undefined }) {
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
              <PaceDot pace={pace} />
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
