import { useActionState, type ReactNode } from "react";
import { planAction, type PlanActionState } from "@/app/(app)/plan/actions";
import { withRetry } from "@/lib/lost-answer";

const INITIAL: PlanActionState = { message: null, changes: [], errors: [] };
const changePlan = withRetry(planAction);

/** State, action and pending flag for a form of `OpButton`s. */
export function usePlanAction() {
  return useActionState(changePlan, INITIAL);
}

/** What the last plan change did, including every session the re-plan moved. */
export function PlanStatus({ state }: { state: PlanActionState }) {
  if (state.errors.length > 0) {
    return (
      <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
        {state.errors.map((error) => (
          <p key={error}>{error}</p>
        ))}
      </div>
    );
  }
  if (state.message === null) return null;
  return (
    <div role="status" className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm">
      <p className="font-medium">{state.message}</p>
      <ul className="mt-1 space-y-0.5 text-muted">
        {state.changes.map((change) => (
          <li key={change}>{change}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A submit button that carries one plan change in its `op` value. `pressed`
 * marks a toggle that is currently on.
 */
export function OpButton({
  value,
  pressed,
  tone = "neutral",
  className = "",
  children,
}: {
  value: string;
  pressed?: boolean;
  tone?: "neutral" | "danger" | "primary";
  className?: string;
  children: ReactNode;
}) {
  const color = pressed || tone === "primary"
    ? "border-accent bg-accent text-accent-foreground"
    : tone === "danger"
      ? "border-border bg-background text-danger"
      : "border-border bg-background";
  return (
    <button
      type="submit"
      name="op"
      value={value}
      aria-pressed={pressed}
      className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-medium transition-opacity active:opacity-80 disabled:opacity-50 ${color} ${className}`}
    >
      {children}
    </button>
  );
}
