import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { Field, TextInput } from "@/components/ui";
import { login } from "@/lib/auth-actions";

export const metadata: Metadata = { title: "Đăng nhập" };

export default function LoginPage() {
  return (
    <AuthShell title="Sức khỏe" subtitle="Đăng nhập để xem dữ liệu của bạn.">
      <AuthForm action={login} submitLabel="Đăng nhập" pendingLabel="Đang đăng nhập…">
        <Field label="Mật khẩu">
          <TextInput type="password" name="password" autoComplete="current-password" required autoFocus />
        </Field>
      </AuthForm>
      <p className="text-center text-sm text-muted">
        Lần đầu dùng app?{" "}
        <Link href="/setup" className="font-medium text-accent">
          Thiết lập mật khẩu
        </Link>
      </p>
    </AuthShell>
  );
}
