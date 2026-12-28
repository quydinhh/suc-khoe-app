import type { Advice } from "@/lib/training/readiness";

/** How hard to go today, judged from this morning's numbers. Sits on the dark top of a screen. */
export function AdviceNote({ advice: { title, text, reason, warning } }: { advice: Advice }) {
  return (
    <section aria-label="Gợi ý mức tập hôm nay">
      <p>
        <strong className="font-semibold">{title}.</strong> <span className="text-foreground/85">{text}</span>
      </p>
      {warning ? <p className="mt-1 text-warn">{warning}</p> : null}
      <p className="mt-1 text-sm text-muted">{reason}</p>
    </section>
  );
}
