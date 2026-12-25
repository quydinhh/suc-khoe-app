import { useActionState, useEffect, useState, type ReactNode } from "react";
import { planAction, type PlanActionState } from "@/app/(app)/plan/actions";
import { withRetry } from "@/lib/lost-answer";
import { planOp } from "@/lib/plan/form";

const INITIAL: PlanActionState = { message: null, changes: [], errors: [], undo: null };
const changePlan = withRetry(planAction);

/** State, action and pending flag for a form of `OpButton`s. */
export function usePlanAction() {
  return useActionState(changePlan, INITIAL);
}

/** What the last plan change did, including every session the re-plan moved. Given `formAction`, it can be taken back. */
export function PlanStatus({ state, formAction, pending }: { state: PlanActionState; formAction?: (formData: FormData) => void; pending?: boolean }) {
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
      {state.undo && formAction ? (
        <form action={formAction} className="mt-2">
          <fieldset disabled={pending}>
            <OpButton value={planOp.undo(state.undo)}>Hoàn tác</OpButton>
          </fieldset>
        </form>
      ) : null}
    </div>
  );
}

/** The answer over the tab bar: the day that was changed, and the days that moved, can be anywhere on the screen. */
export function PlanToast({ state, formAction, pending }: { state: PlanActionState; formAction: (formData: FormData) => void; pending: boolean }) {
  const [closed, setClosed] = useState<PlanActionState | null>(null);
  // A screen that is left is kept, and would still show the old answer on return.
  useEffect(() => () => setClosed(state), [state]);
  if (state === closed || (state.message === null && state.errors.length === 0)) return null;
  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md px-3 pb-2">
      <div className="relative rounded-xl bg-surface shadow-lg">
        <PlanStatus state={state} formAction={formAction} pending={pending} />
        <button type="button" aria-label="Đóng" onClick={() => setClosed(state)} className="absolute top-0 right-0 flex h-11 w-11 items-center justify-center text-xl text-muted">
          ×
        </button>
      </div>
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
