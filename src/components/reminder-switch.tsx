"use client";

import { useEffect, useState } from "react";
import { disableDevice, enableDevice, getPushKey, sendTestReminder } from "@/app/(app)/settings/reminder-actions";
import { PrimaryButton } from "@/components/ui";
import { explainFailure } from "@/lib/sign-in-again";
import { currentSubscription, deviceState, subscribe, type DeviceState } from "@/lib/push/device";

/** Null until the browser has been asked. */
export function useDeviceState() {
  const [state, setState] = useState<DeviceState | null>(null);
  useEffect(() => {
    let active = true;
    deviceState().then(
      (current) => active && setState(current),
      () => active && setState("unsupported"),
    );
    return () => {
      active = false;
    };
  }, []);
  return [state, setState] as const;
}

/** Turns notifications on, or says what stands in the way. */
export function EnableReminders({ state, onChange }: { state: DeviceState; onChange: (state: DeviceState) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (state === "needs-install") {
    return (
      <p className="text-sm text-muted">
        iPhone chỉ cho thông báo khi app mở từ Màn hình chính. Trong Safari, bấm nút Chia sẻ, chọn “Thêm vào Màn hình chính”, rồi mở app từ biểu tượng mới và bật ở đây.
      </p>
    );
  }
  if (state === "blocked") {
    return <p className="text-sm text-muted">Thông báo của app đang bị chặn. Trên iPhone, mở Cài đặt, mục Thông báo, chọn app này rồi bật Cho phép thông báo.</p>;
  }
  if (state === "unsupported") return <p className="text-sm text-muted">Trình duyệt này không nhận được thông báo.</p>;
  if (state === "on") return null;

  async function enable() {
    setBusy(true);
    setProblem(null);
    try {
      const subscription = await subscribe(getPushKey);
      if (!subscription) return onChange(await deviceState());
      const { ok } = await enableDevice(subscription.toJSON());
      if (!ok) throw new Error("The server did not accept this device");
      await sendTestReminder();
      onChange("on");
    } catch (error) {
      console.error("Turning on notifications failed", error);
      setProblem(explainFailure(error, "Chưa bật được thông báo. Kiểm tra mạng rồi thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PrimaryButton type="button" onClick={enable} disabled={busy}>
        {busy ? "Đang bật…" : "Bật thông báo"}
      </PrimaryButton>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </>
  );
}

export async function turnOff(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await disableDevice(subscription.endpoint);
  await subscription.unsubscribe();
}
