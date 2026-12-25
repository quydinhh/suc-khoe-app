import type { ReactNode } from "react";
import { Chevron, Cues, ExerciseMotion, ExerciseRow, MuscleChips } from "@/components/exercise";
import { TONE_CLASS } from "@/components/session-badge";
import { Card } from "@/components/ui";
import { EXERCISES } from "@/lib/training/exercises";
import { formatRest, formatTarget, type Block, type Prescription, type Tone } from "@/lib/training/guides";
import { liftLink, type LiftLink } from "@/lib/training/lift-anchor";
import { loggerSetup, type LoggerContext } from "@/lib/training/logger-options";
import type { SetsInput } from "./actions";
import { SetLogger, type LiftPlace } from "./set-logger";

/** Given when the session can be logged: a strength session today or on an earlier day. */
export type Logging = LoggerContext & { session: SetsInput["session"]; live: boolean };

/** One part of a session. The main lifts are always in view, everything else folds. */
export function GuideBlock({ block, tone, logging, open }: { block: Block; tone: Tone; logging: Logging | null; open: boolean }) {
  if (block.kind === "exercises" && block.items.some((item) => item.alternatives)) {
    return (
      <ol aria-label={block.title} className="flex flex-col gap-3">
        {block.items.map((item, index) => {
          const link = logging ? liftLink(logging.session, logging.day, item.exercise) : undefined;
          return (
            <li key={item.exercise} id={link?.anchor} className="scroll-mt-[calc(env(safe-area-inset-top)+0.5rem)]">
              <ExerciseCard item={item} number={index + 1} tone={tone} logging={logging} link={link} />
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <Card className="py-1!">
      <details open={open} className="group/block">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
          <h2 className="flex-1 font-semibold">{block.title}</h2>
          {block.meta ? <span className="text-sm text-muted">{block.meta}</span> : null}
          <Chevron className="group-open/block:rotate-180" />
        </summary>
        {block.note ? <p className="text-sm text-muted">{block.note}</p> : null}
        <ul className="divide-y divide-border">
          {block.kind === "exercises"
            ? block.items.map((item) => (
                <li key={item.exercise}>
                  <ExerciseRow id={item.exercise} note={[formatTarget(item.target), item.note, item.rest ? `nghỉ ${formatRest(item.rest)}` : null].filter(Boolean).join(", ")}>
                    {logging ? <ItemLogger item={item} logging={logging} /> : null}
                  </ExerciseRow>
                </li>
              ))
            : block.steps.map((step) => (
                <li key={step.name} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
                  <span>
                    <span className="font-medium">{step.name}</span>
                    {step.detail ? <span className="block text-muted">{step.detail}</span> : null}
                  </span>
                  <span className="max-w-[45%] shrink-0 text-right text-muted">{step.dose}</span>
                </li>
              ))}
        </ul>
      </details>
    </Card>
  );
}

function ItemLogger({ item, logging, place }: { item: Prescription; logging: Logging; place?: LiftPlace }) {
  return <SetLogger place={place} day={logging.day} session={logging.session} live={logging.live} {...loggerSetup(item, logging)} />;
}

function ExerciseCard({ item, number, tone, logging, link }: { item: Prescription; number: number; tone: Tone; logging: Logging | null; link?: LiftLink }) {
  const exercise = EXERCISES[item.exercise];
  const color = TONE_CLASS[tone];
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${color.tint} ${color.text}`}>
          {number}
        </span>
        <div>
          <h3 className="font-semibold">{exercise.name}</h3>
          <p className="text-sm text-muted">
            {[formatTarget(item.target), item.rest ? `nghỉ ${formatRest(item.rest)}` : null].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>

      <ExerciseMotion id={item.exercise} />

      {logging ? <ItemLogger item={item} logging={logging} place={link && { order: number, link }} /> : null}

      <Fold title="Kỹ thuật">
        <div className="flex flex-col gap-3 pt-1 pb-3">
          <Cues id={item.exercise} />
          <MuscleChips id={item.exercise} />
        </div>
      </Fold>

      {item.alternatives ? (
        <Fold title="Bài thay thế">
          <ul className="divide-y divide-border">
            {item.alternatives.map((alternative) => (
              <li key={alternative.exercise}>
                <ExerciseRow id={alternative.exercise} note={alternative.when} />
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}
    </Card>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/fold -mt-2 -mb-1 border-t border-border pt-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
        {title}
        <Chevron className="group-open/fold:rotate-180" />
      </summary>
      {children}
    </details>
  );
}
