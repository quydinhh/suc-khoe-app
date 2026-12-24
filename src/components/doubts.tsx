import { useEffect, useRef } from "react";
import { CONFIRMED_FIELD, doubtsKey } from "@/lib/doubts";

/** Asks inside a form whether odd numbers are right. Submitting the form again confirms them. */
export function Doubts({ messages }: { messages: readonly string[] }) {
  const box = useRef<HTMLDivElement>(null);
  const key = doubtsKey(messages);
  // The button that was tapped may be far from here.
  useEffect(() => {
    if (key !== "") box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [key]);

  if (key === "") return null;
  return (
    <div ref={box} role="alert" className="rounded-xl border border-intense bg-intense/10 px-3 py-2 text-sm">
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
      <p className="mt-1 font-medium">Sửa lại số, hoặc bấm “Vẫn lưu” nếu đồng hồ ghi đúng như vậy.</p>
      <input type="hidden" name={CONFIRMED_FIELD} value={key} />
    </div>
  );
}
