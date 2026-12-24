"use client";

import { Problem } from "@/components/problem";
import { PrimaryButton } from "@/components/ui";

/** Keeps the tab bar, so the other screens stay within reach. */
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Problem title="Chưa mở được trang này" text="Hãy thử lại, hoặc chờ ít phút.">
      <PrimaryButton type="button" onClick={() => retry()}>
        Thử lại
      </PrimaryButton>
    </Problem>
  );
}
