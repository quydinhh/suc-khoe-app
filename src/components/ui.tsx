import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-border bg-surface p-4 ${className}`}>
      {children}
    </section>
  );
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
      <span className="text-sm font-medium">{label}</span>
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
      className={`h-12 w-full min-w-0 max-w-full appearance-none rounded-xl border border-border bg-background px-3 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 ${className}`}
    />
  );
}

export function FormError({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null;
  return (
    <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}

/** A link of a word or two. The padding makes it easy to hit without taking up room. */
export function TextLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="-m-3 p-3 text-sm font-medium text-accent">
      {children}
    </Link>
  );
}

export function PrimaryButton({ className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      {...props}
      className={`h-12 w-full rounded-xl bg-accent px-4 font-semibold text-accent-foreground transition-opacity active:opacity-80 disabled:opacity-50 ${className}`}
    />
  );
}
