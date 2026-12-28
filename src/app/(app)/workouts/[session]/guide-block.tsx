import { ExerciseLink } from "@/components/exercise";
import { Fold } from "@/components/rows";
import { formatRest, formatTarget, type Block, type Prescription } from "@/lib/training/guides";

const inWords = ({ target, note, rest }: Prescription) => [formatTarget(target), note, rest ? `nghỉ ${formatRest(rest)}` : null].filter(Boolean).join(", ");

/** One part of a session, as a row that opens. */
export function GuideBlock({ block, from }: { block: Block; from: string }) {
  return (
    <Fold title={<h2 className="text-base font-semibold">{block.title}</h2>} value={block.meta}>
      <GuideItems block={block} from={from} />
    </Fold>
  );
}

/** `from` is the query that brings the way back to this guide from an exercise. */
export function GuideItems({ block, from }: { block: Block; from: string }) {
  return (
    <>
      {block.note ? <p className="mb-1 text-sm text-muted">{block.note}</p> : null}
      <ul className="divide-y divide-border">
        {block.kind === "exercises"
          ? block.items.map((item) => (
              <li key={item.exercise}>
                <ExerciseLink id={item.exercise} note={inWords(item)} from={from} />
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
    </>
  );
}
