import { useEffect, useRef } from "react";
import { CONFIRMED_FIELD, doubtsKey } from "@/lib/doubts";

/** Asks whether odd numbers are right. Submitting the form again confirms them. Outside the form, `form` is its id. */
export function Doubts({ messages, form }: { messages: readonly string[]; form?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const key = doubtsKey(messages);
  // The button that was tapped may be far from here.
  useEffect(() => {
    if (key !== "") box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [key]);

  if (key === "") return null;
  return (
    <div ref={box} role="alert" className="rounded-2xl bg-warn/12 px-3.5 py-2.5 text-sm">
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
      <p className="mt-1 font-medium">Sửa lại, hoặc bấm “Vẫn lưu” nếu đúng như vậy.</p>
      <input type="hidden" form={form} name={CONFIRMED_FIELD} value={key} />
    </div>
  );
}
