import type { Metadata } from "next";
import Link from "next/link";
import { Problem } from "@/components/problem";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Không có trang này" };

export default function NotFound() {
  return (
    <Problem title="Không có trang này" text="Đường dẫn sai hoặc trang đã bỏ.">
      <Link href="/" className={buttonClass("main")}>
        Về Hôm nay
      </Link>
    </Problem>
  );
}
