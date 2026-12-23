import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { Field, TextInput } from "@/components/ui";
import { setup } from "@/lib/auth-actions";

export const metadata: Metadata = { title: "Thiết lập" };

export default function SetupPage() {
  return (
    <AuthShell title="Thiết lập lần đầu" subtitle="Nhập mã thiết lập và đặt mật khẩu cho riêng bạn. Trang này chỉ dùng được một lần.">
      <AuthForm action={setup} submitLabel="Lưu mật khẩu" pendingLabel="Đang lưu…">
        <Field label="Mã thiết lập" hint="Giá trị của biến SETUP_TOKEN trên máy chủ.">
          <TextInput type="password" name="code" autoComplete="off" required />
        </Field>
        <Field label="Mật khẩu mới" hint="Ít nhất 10 ký tự.">
          <TextInput type="password" name="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <Field label="Nhập lại mật khẩu">
          <TextInput type="password" name="confirm" autoComplete="new-password" minLength={10} required />
        </Field>
      </AuthForm>
      <p className="text-center text-sm text-muted">
        Đã có mật khẩu?{" "}
        <Link href="/login" className="font-medium text-accent">
          Đăng nhập
        </Link>
      </p>
    </AuthShell>
  );
}
