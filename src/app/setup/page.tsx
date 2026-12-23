import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { Field, TextInput } from "@/components/ui";
import { setup } from "@/lib/auth-actions";
import { SETUP_CLOSED_MESSAGE, SETUP_DONE_MESSAGE, setupStatus } from "@/lib/setup";

export const metadata: Metadata = { title: "Thiết lập" };

export default function SetupPage() {
  return (
    <AuthShell title="Thiết lập lần đầu" subtitle="Đặt mật khẩu cho riêng bạn. Trang này chỉ dùng được một lần.">
      <Suspense fallback={null}>
        <SetupForm />
      </Suspense>
      <p className="text-center text-sm text-muted">
        Đã có mật khẩu?{" "}
        <Link href="/login" className="font-medium text-accent">
          Đăng nhập
        </Link>
      </p>
    </AuthShell>
  );
}

/** Reads the setup status per request, so the page never shows a form that cannot work. */
async function SetupForm() {
  await connection();
  const status = await setupStatus();

  if (status === "done" || status === "closed") {
    return (
      <p role="status" className="rounded-xl border border-border bg-surface px-3 py-3 text-center text-sm">
        {status === "done" ? SETUP_DONE_MESSAGE : SETUP_CLOSED_MESSAGE}
      </p>
    );
  }

  return (
    <AuthForm action={setup} submitLabel="Lưu mật khẩu" pendingLabel="Đang lưu…">
      {status === "code" ? (
        <Field label="Mã thiết lập" hint="Giá trị của biến SETUP_TOKEN trên máy chủ.">
          <TextInput type="password" name="code" autoComplete="off" required />
        </Field>
      ) : null}
      <Field label="Mật khẩu mới" hint="Ít nhất 10 ký tự.">
        <TextInput type="password" name="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label="Nhập lại mật khẩu">
        <TextInput type="password" name="confirm" autoComplete="new-password" minLength={10} required />
      </Field>
    </AuthForm>
  );
}
