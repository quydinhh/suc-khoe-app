"use client";

import { useState } from "react";
import { logout } from "@/lib/auth-actions";
import { useUnsent } from "@/lib/training/set-queue";

/** Asks first while sets are still on the phone: they can only be sent after signing in again. */
export function SignOutButton() {
  const waiting = useUnsent().length > 0;
  const [asked, setAsked] = useState(false);
  const asking = waiting && asked;
  return (
    <form
      action={logout}
      onSubmit={(event) => {
        if (!waiting || asked) return;
        event.preventDefault();
        setAsked(true);
      }}
      className="flex flex-col gap-3"
    >
      {asking ? (
        <p role="alert" className="text-sm">
          Còn hiệp tập chưa gửi. Khi bạn đăng nhập lại trên máy này, app mới gửi tiếp.
        </p>
      ) : null}
      <button type="submit" className="h-12 w-full rounded-xl border border-border font-semibold text-danger active:opacity-80">
        {asking ? "Vẫn đăng xuất" : "Đăng xuất mọi máy"}
      </button>
    </form>
  );
}
