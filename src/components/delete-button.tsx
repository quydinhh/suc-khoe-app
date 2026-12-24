"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

/** Deletes a saved record with two taps: the first one only asks. */
export function DeleteButton({ action, name, value, children }: { action: (formData: FormData) => Promise<void>; name: string; value: string; children: string }) {
  const [asked, setAsked] = useState(false);
  // Next keeps visited screens. Coming back later starts with the question again.
  useEffect(() => () => setAsked(false), []);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (asked) return;
        event.preventDefault();
        setAsked(true);
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name={name} value={value} />
      {asked ? (
        <p role="alert" className="text-center text-sm">
          Xóa rồi không lấy lại được.
        </p>
      ) : null}
      <Submit>{asked ? "Chạm lần nữa để xóa" : children}</Submit>
      {asked ? (
        <button type="button" onClick={() => setAsked(false)} className="h-11 text-sm font-medium">
          Giữ lại
        </button>
      ) : null}
    </form>
  );
}

function Submit({ children }: { children: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="h-12 w-full rounded-xl border border-border font-semibold text-danger active:opacity-80 disabled:opacity-50">
      {pending ? "Đang xóa…" : children}
    </button>
  );
}
