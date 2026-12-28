"use client";

import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Chevron } from "@/components/exercise";
import { ROW, RowText, type RowProps } from "@/components/rows";
import { useCoverStep } from "@/lib/back-steps";

/** Pulled down this far, in pixels, it closes. */
const CLOSE_AFTER = 90;

/** A panel that comes up from the bottom over the screen. Pull it down, tap beside it, step back or use the button to close it. */
export function Sheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const from = useRef<number | null>(null);
  const id = useId();
  useCoverStep(open, onClose);

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => element.close();
  }, [open]);

  function pull(event: PointerEvent, done: boolean) {
    const element = dialog.current;
    if (from.current === null || !element) return;
    const distance = Math.max(0, event.clientY - from.current);
    element.style.transition = done ? "" : "none";
    element.style.translate = done ? "" : `0 ${distance}px`;
    if (!done) return;
    from.current = null;
    if (distance > CLOSE_AFTER) onClose();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      // Also comes in late, after it has been opened again.
      onClose={() => {
        if (!dialog.current?.open) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="mx-auto mt-auto mb-0 max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)] w-full max-w-md translate-y-full overflow-y-auto overscroll-contain rounded-t-[32px] bg-background text-foreground transition-[translate,display,overlay] duration-300 transition-discrete backdrop:bg-black/50 open:translate-y-0 starting:open:translate-y-full motion-reduce:transition-none"
    >
      {/* Fills the dialog, so that a tap on its own box can only be one beside the panel. */}
      <div className="flex flex-col gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <div className="sticky top-0 z-10 -mx-4 flex items-end justify-between gap-3 bg-background px-4 pb-1">
          <div
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              from.current = event.clientY;
            }}
            onPointerMove={(event) => pull(event, false)}
            onPointerUp={(event) => pull(event, true)}
            onPointerCancel={(event) => pull(event, true)}
            className="min-w-0 flex-1 touch-none pt-2.5"
          >
            <span aria-hidden="true" className="absolute top-2.5 left-1/2 h-1.25 w-10 -translate-x-1/2 rounded-full bg-muted/40" />
            <h2 id={id} className="pt-5 text-[1.75rem] leading-9 tracking-normal uppercase display">
              {title}
            </h2>
          </div>
          <button type="button" aria-label="Đóng" onClick={onClose} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fill">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** A row that opens a sheet. With `once`, sending a form from the sheet closes it. */
export function SheetRow({ sheet, icon, once, children, ...text }: RowProps & { sheet: string; icon?: ReactNode; once?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={`${ROW} w-full text-left active:opacity-70`}>
        {icon}
        <RowText {...text} />
        <Chevron className="-rotate-90" />
      </button>
      <Sheet title={sheet} open={open} onClose={() => setOpen(false)}>
        {once ? <div onSubmit={() => setOpen(false)}>{children}</div> : children}
      </Sheet>
    </div>
  );
}
