"use client";

import { useEffect, useState } from "react";
import { Problem } from "@/components/problem";
import { PrimaryButton } from "@/components/ui";

const RETRY_AGAIN_MS = 30_000;
/** Kept outside the component, which is a new one after every retry. */
let retriedAt = -Infinity;

/**
 * Most of the time the page itself is fine and only its answer got cut off on
 * the way, so this first opens it again by itself. Keeps the tab bar, so the
 * other screens stay within reach.
 */
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  const [isRetrying, setIsRetrying] = useState(() => performance.now() - retriedAt > RETRY_AGAIN_MS);

  useEffect(() => {
    if (!isRetrying) return;
    retriedAt = performance.now();
    retry();
    // Still here after a while: the retry got nowhere.
    const timer = setTimeout(() => setIsRetrying(false), RETRY_AGAIN_MS / 3);
    return () => clearTimeout(timer);
  }, [isRetrying, retry]);

  if (isRetrying) {
    return (
      <p role="status" className="flex flex-1 items-center justify-center text-muted">
        Đang mở lại…
      </p>
    );
  }
  return (
    <Problem title="Chưa mở được trang này" text="Hãy thử lại, hoặc chờ ít phút.">
      <PrimaryButton type="button" onClick={() => retry()}>
        Thử lại
      </PrimaryButton>
    </Problem>
  );
}
