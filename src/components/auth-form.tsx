"use client";

import { useActionState, type ReactNode } from "react";
import type { AuthFormState } from "@/lib/auth-actions";
import { FormError, PrimaryButton } from "@/components/ui";

type AuthAction = (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;

/** Shared shell for the login and setup forms: runs the action and shows its error. */
export function AuthForm({
  action,
  submitLabel,
  pendingLabel,
  children,
}: {
  action: AuthAction;
  submitLabel: string;
  pendingLabel: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {children}
      <FormError messages={state.error ? [state.error] : []} />
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </PrimaryButton>
    </form>
  );
}
