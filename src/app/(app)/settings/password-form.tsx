"use client";

import { startTransition, useActionState, useState } from "react";
import { Field, FormError, PrimaryButton, TextInput } from "@/components/ui";
import { changePassword } from "@/lib/auth-actions";

export function PasswordForm() {
  const [open, setOpen] = useState(false);
  const [state, change, pending] = useActionState(changePassword, {});

  if (!open || state.changed) {
    return (
      <>
        {state.changed ? (
          <p role="status" className="text-sm">
            Đã đổi mật khẩu. Các máy khác phải đăng nhập lại.
          </p>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="h-12 w-full rounded-xl border border-border font-semibold active:opacity-80">
            Đổi mật khẩu
          </button>
        )}
      </>
    );
  }
  return (
    <form
      // Not `action`: React would empty the fields after a mistake too.
      onSubmit={(event) => {
        event.preventDefault();
        const entries = new FormData(event.currentTarget);
        startTransition(() => change(entries));
      }}
      className="flex flex-col gap-4"
    >
      <Field label="Mật khẩu hiện tại">
        <TextInput type="password" name="current" autoComplete="current-password" required />
      </Field>
      <Field label="Mật khẩu mới" hint="Ít nhất 10 ký tự.">
        <TextInput type="password" name="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label="Nhập lại mật khẩu mới">
        <TextInput type="password" name="confirm" autoComplete="new-password" minLength={10} required />
      </Field>
      <FormError messages={state.error ? [state.error] : []} />
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Đang đổi…" : "Đổi mật khẩu"}
      </PrimaryButton>
    </form>
  );
}
