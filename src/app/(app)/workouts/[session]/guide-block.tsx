import { Chevron, Cues, ExerciseFrames, ExerciseRow, MuscleChips } from "@/components/exercise";
import { TONE_CLASS } from "@/components/session-badge";
import { Card } from "@/components/ui";
import { EXERCISES } from "@/lib/training/exercises";
import type { Block, Interval, Prescription, Tone } from "@/lib/training/guides";

/** One part of a session: a checklist of steps, a set of exercises or an interval run. */
export function GuideBlock({ block, tone }: { block: Block; tone: Tone }) {
  if (block.kind === "exercises") {
    // The main lifts get full cards. Extras stay folded so they do not bury the program.
    const main = block.items.some((item) => item.alternatives);
    return main ? (
      <section className="flex flex-col gap-3">
        <BlockHeading block={block} />
        <ol className="flex flex-col gap-3">
          {block.items.map((item, index) => (
            <li key={item.exercise}>
              <ExerciseCard item={item} number={index + 1} tone={tone} />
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
              <ExerciseRow id={item.exercise} note={[item.volume, item.rest ? `nghỉ ${item.rest}` : null].filter(Boolean).join(", ")}>
                {item.why ? <p className="text-sm">{item.why}</p> : null}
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

function ExerciseCard({ item, number, tone }: { item: Prescription; number: number; tone: Tone }) {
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
          <dd className="font-semibold">{item.volume}</dd>
        </div>
        {item.rest ? (
          <div>
            <dt className="text-xs text-muted">Nghỉ giữa hiệp</dt>
            <dd className="font-semibold">{item.rest}</dd>
          </div>
        ) : null}
      </dl>

      {item.why ? <p className={`text-sm font-medium ${color.text}`}>{item.why}</p> : null}
      <Cues id={item.exercise} />
      <MuscleChips id={item.exercise} />

      {item.alternatives ? (
        <details className="group/alt -mb-1 border-t border-border pt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
            Bài thay thế ({item.alternatives.length})
            <Chevron className="group-open/alt:rotate-180" />
          </summary>
          <ul className="divide-y divide-border">
            {item.alternatives.map((alternative) => (
              <li key={alternative.exercise}>
                <ExerciseRow id={alternative.exercise} note={alternative.when} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}

/** The run drawn as bars: width is time, height is effort. */
function IntervalProfile({ rounds, intervals, tone }: { rounds: number; intervals: readonly Interval[]; tone: Tone }) {
  const color = TONE_CLASS[tone];
  return (
    <>
      <div role="img" aria-label={`${rounds} vòng, mỗi vòng gồm ${intervals.map((i) => `${i.name} ${i.seconds} giây`).join(", ")}`} className="flex h-20 items-end gap-1">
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
              {interval.seconds} giây, RPE {interval.effort}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
