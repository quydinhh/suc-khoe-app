import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[22px] bg-surface p-4 ${className}`}>{children}</section>;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function TextInput({ className = "", ...props }: ComponentProps<"input">) {
  return (
    <input
      {...props}
      // Safari on iPhone gives date and time inputs a width of their own unless their native look is off.
      className={`h-12 w-full min-w-0 max-w-full appearance-none rounded-[14px] border border-border bg-surface px-3.5 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 ${className}`}
    />
  );
}

/** A text input with its unit at the end of it. */
export function UnitInput({ unit, className = "", ...props }: ComponentProps<"input"> & { unit: ReactNode }) {
  return (
    <span className="relative block">
      <TextInput {...props} className={`pr-15 ${className}`} />
      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-muted">{unit}</span>
    </span>
  );
}

export function FormError({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null;
  return (
    <div role="alert" className="rounded-2xl bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}

/** A link of a word or two. The padding makes it easy to hit without taking up room. */
export function TextLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="-m-3 p-3 text-sm font-semibold text-accent">
      {children}
    </Link>
  );
}

const LOOK = {
  main: "min-h-14 bg-action text-lg font-bold text-action-foreground",
  quiet: "min-h-14 bg-fill font-semibold",
  plain: "min-h-11 text-sm font-semibold text-accent",
};

/** Of a button or a link. "main" is what to do next: at most one per screen, so everything else is "quiet" or "plain". */
export function buttonClass(look: keyof typeof LOOK): string {
  return `flex w-full items-center justify-center rounded-[18px] px-4 text-center transition-transform active:scale-[0.97] disabled:opacity-50 ${LOOK[look]}`;
}

/** A link that is what to do next. */
export function ButtonLink({ className = "", ...props }: ComponentProps<typeof Link>) {
  return <Link {...props} className={`${buttonClass("main")} ${className}`} />;
}

export function PrimaryButton({ className = "", ...props }: ComponentProps<"button">) {
  return <button {...props} className={`${buttonClass("main")} ${className}`} />;
}
