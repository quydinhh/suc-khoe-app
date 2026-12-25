"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { FormError, TextInput } from "@/components/ui";
import { setSignInNeeded, useSignInNeeded } from "@/lib/sign-in-again";
import { sendUnsent } from "@/lib/training/set-queue";

/** Over the top of the screen when the session has ended, so that nothing typed below it is lost. */
export function SignInAgain() {
  return useSignInNeeded() ? <PasswordBar /> : null;
}

function PasswordBar() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    setPending(true);
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const answer = (await response.json()) as { error?: string };
        return setError(answer.error ?? "Chưa đăng nhập được. Thử lại nhé.");
      }
      setSignInNeeded(false);
      void sendUnsent();
      // Links that were looked up while signed out all lead to the sign-in page.
      router.refresh();
    } catch (failure) {
      console.error("Signing in again failed", failure);
      setError("Chưa đăng nhập được. Kiểm tra mạng rồi thử lại.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-label="Đăng nhập lại" className="fixed inset-x-0 top-[env(safe-area-inset-top)] z-30 mx-auto max-w-md px-3 pt-2">
      <form onSubmit={submit} className="flex flex-col gap-2 rounded-2xl border border-intense bg-surface p-3 shadow-lg">
        <p role="alert" className="text-sm font-medium">
          Đã hết hạn đăng nhập
        </p>
        <div className="flex gap-2">
          <TextInput type="password" name="password" aria-label="Mật khẩu" placeholder="Mật khẩu" autoComplete="current-password" required className="flex-1" />
          <button type="submit" disabled={pending} className="h-12 shrink-0 rounded-xl bg-accent px-4 font-semibold text-accent-foreground active:opacity-80 disabled:opacity-50">
            Đăng nhập
          </button>
        </div>
        <FormError messages={error ? [error] : []} />
      </form>
    </section>
  );
}
