import type { Metadata } from "next";
import Link from "next/link";
import { Problem } from "@/components/problem";

export const metadata: Metadata = { title: "Không có trang này" };

export default function NotFound() {
  return (
    <Problem title="Không có trang này" text="Đường dẫn sai hoặc trang đã bỏ.">
      <Link href="/" className="flex h-12 w-full items-center justify-center rounded-xl bg-accent px-4 font-semibold text-accent-foreground">
        Về Hôm nay
      </Link>
    </Problem>
  );
}
