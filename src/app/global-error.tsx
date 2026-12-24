"use client";

import "./globals.css";
import { Problem } from "@/components/problem";
import { PrimaryButton } from "@/components/ui";

/** The last resort: replaces the root layout too, so it brings its own document. */
export default function GlobalError() {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <title>Sức khỏe</title>
        <Problem title="Chưa mở được app" text="Hãy thử lại, hoặc chờ ít phút.">
          <PrimaryButton type="button" onClick={() => location.reload()}>
            Thử lại
          </PrimaryButton>
        </Problem>
      </body>
    </html>
  );
}
