import Link from "next/link";
import type { ReactNode } from "react";
import { Chevron } from "@/components/exercise";

export const ROW = "flex min-h-13 items-center justify-between gap-3 py-2";

/** A card made of rows with a line between them. */
export function Rows({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`divide-y divide-border rounded-[22px] bg-surface px-4 ${className}`}>{children}</div>;
}

/** `note` is a second line under the title. */
export function RowText({ title, note, value }: { title: ReactNode; note?: ReactNode; value?: ReactNode }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block">{title}</span>
        {note ? <span className="block text-sm text-muted">{note}</span> : null}
      </span>
      {value === undefined || value === null ? null : <span className="max-w-[58%] shrink-0 text-right text-muted">{value}</span>}
    </>
  );
}

export type RowProps = Parameters<typeof RowText>[0];

export function Row({ icon, ...text }: RowProps & { icon?: ReactNode }) {
  return (
    <div className={ROW}>
      {icon}
      <RowText {...text} />
    </div>
  );
}

export function RowLink({ href, replace, icon, ...text }: RowProps & { href: string; replace?: boolean; icon?: ReactNode }) {
  return (
    <Link href={href} replace={replace} className={`${ROW} active:opacity-70`}>
      {icon}
      <RowText {...text} />
      <Chevron className="-rotate-90" />
    </Link>
  );
}

/** At the start of a row, to find it by its shape. */
export function RowIcon({ path }: { path: string }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fill">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={path} />
      </svg>
    </span>
  );
}

/** A row that opens to more. With `onToggle` its owner keeps track of `open`. */
export function Fold({ children, open, onToggle, ...text }: RowProps & { children: ReactNode; open?: boolean; onToggle?: (open: boolean) => void }) {
  return (
    <details open={open} onToggle={onToggle && ((event) => onToggle(event.currentTarget.open))} className="group/fold">
      <summary className={`${ROW} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <RowText {...text} />
        <Chevron className="group-open/fold:rotate-180" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}
