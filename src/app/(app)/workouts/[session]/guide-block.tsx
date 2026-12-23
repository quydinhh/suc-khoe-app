import type { ReactNode } from "react";
import { Chevron, Cues, ExerciseFrames, ExerciseRow, MuscleChips } from "@/components/exercise";
import { TONE_CLASS } from "@/components/session-badge";
import { Card } from "@/components/ui";
import { EXERCISES } from "@/lib/training/exercises";
import { formatRest, formatTarget, type Block, type Interval, type Prescription, type Tone } from "@/lib/training/guides";
import { loggerSetup, type LoggerContext } from "@/lib/training/logger-options";
import type { SetsInput } from "./actions";
import { SetLogger } from "./set-logger";

/** Given when the session can be logged: a strength session today or on an earlier day. */
export type Logging = LoggerContext & { session: SetsInput["session"]; live: boolean };

/** One part of a session: a checklist of steps, a set of exercises or an interval run. */
export function GuideBlock({ block, tone, logging }: { block: Block; tone: Tone; logging: Logging | null }) {
  if (block.kind === "exercises") {
    // The main lifts get full cards. Extras stay folded so they do not bury the program.
    const main = block.items.some((item) => item.alternatives);
    return main ? (
      <section className="flex flex-col gap-3">
        <BlockHeading block={block} />
        <ol className="flex flex-col gap-3">
          {block.items.map((item, index) => (
            <li key={item.exercise}>
              <ExerciseCard item={item} number={index + 1} tone={tone} logging={logging} />
            </li>
          ))}
        </ol>
      </section>
    ) : (
      <Card>
        <BlockHeading block={block} />
        <ul className="mt-1 divide-y divide-border">
          {block.items.map((item) => (
            <li key={item.exercise}>
              <ExerciseRow id={item.exercise} note={[formatTarget(item.target), item.note, item.rest ? `nghỉ ${formatRest(item.rest)}` : null].filter(Boolean).join(", ")}>
                {item.why ? <p className="text-sm">{item.why}</p> : null}
                {logging ? <ItemLogger item={item} logging={logging} /> : null}
              </ExerciseRow>
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <BlockHeading block={block} />
      {block.kind === "steps" ? (
        <ul className="divide-y divide-border">
          {block.steps.map((step) => (
            <li key={step.name} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
              <span>
                <span className="font-medium">{step.name}</span>
                {step.detail ? <span className="block text-muted">{step.detail}</span> : null}
              </span>
              <span className="max-w-[45%] shrink-0 text-right text-muted">{step.dose}</span>
            </li>
          ))}
        </ul>
      ) : (
        <IntervalProfile rounds={block.rounds} intervals={block.intervals} tone={tone} />
      )}
    </Card>
  );
}

function BlockHeading({ block }: { block: Block }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">{block.title}</h2>
        {block.meta ? <span className="shrink-0 text-sm text-muted">{block.meta}</span> : null}
      </div>
      {block.note ? <p className="text-sm text-muted">{block.note}</p> : null}
    </div>
  );
}

function ItemLogger({ item, logging }: { item: Prescription; logging: Logging }) {
  return <SetLogger day={logging.day} session={logging.session} live={logging.live} {...loggerSetup(item, logging)} />;
}

function ExerciseCard({ item, number, tone, logging }: { item: Prescription; number: number; tone: Tone; logging: Logging | null }) {
  const exercise = EXERCISES[item.exercise];
  const color = TONE_CLASS[tone];
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${color.tint} ${color.text}`}>
          {number}
        </span>
        <div>
          <h3 className="font-semibold">{exercise.name}</h3>
          <p className="text-sm text-muted">{exercise.summary}</p>
        </div>
      </div>

      <ExerciseFrames id={item.exercise} />

      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-background px-3 py-2.5">
        <div>
          <dt className="text-xs text-muted">Hiệp × lần</dt>
          <dd className="font-semibold">{formatTarget(item.target)}</dd>
        </div>
        {item.rest ? (
          <div>
            <dt className="text-xs text-muted">Nghỉ giữa hiệp</dt>
            <dd className="font-semibold">{formatRest(item.rest)}</dd>
          </div>
        ) : null}
      </dl>

      {logging ? <ItemLogger item={item} logging={logging} /> : null}

      {item.why ? <p className={`text-sm font-medium ${color.text}`}>{item.why}</p> : null}
      {logging ? (
        // Folded while logging, so the next exercise stays close.
        <Fold title="Lưu ý kỹ thuật">
          <div className="flex flex-col gap-3 pt-1 pb-3">
            <Cues id={item.exercise} />
            <MuscleChips id={item.exercise} />
          </div>
        </Fold>
      ) : (
        <>
          <Cues id={item.exercise} />
          <MuscleChips id={item.exercise} />
        </>
      )}

      {item.alternatives ? (
        <Fold title={`Bài thay thế (${item.alternatives.length})`}>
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

/** The run drawn as bars: width is time, height is effort. */
function IntervalProfile({ rounds, intervals, tone }: { rounds: number; intervals: readonly Interval[]; tone: Tone }) {
  const color = TONE_CLASS[tone];
  return (
    <>
      <div role="img" aria-label={`${rounds} vòng, mỗi vòng gồm ${intervals.map((i) => `${i.name} ${formatRest(i.seconds)}`).join(", ")}`} className="flex h-20 items-end gap-1">
        {Array.from({ length: rounds }, (_, round) => (
          <div key={round} className="flex h-full flex-1 items-end gap-px">
            {intervals.map((interval) => (
              <span
                key={interval.name}
                className={`rounded-t-sm ${color.bar}`}
                style={{ flexGrow: interval.seconds, height: `${interval.effort * 10}%`, opacity: 0.25 + interval.effort * 0.09 }}
              />
            ))}
          </div>
        ))}
      </div>
      <ul className="grid grid-cols-3 gap-2 text-sm">
        {intervals.map((interval) => (
          <li key={interval.name}>
            <span className="block font-semibold">{interval.name}</span>
            <span className="text-muted">
              {formatRest(interval.seconds)}, RPE {interval.effort}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
