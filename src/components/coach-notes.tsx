import Link from "next/link";
import { NoteMark } from "@/components/remarks";
import type { CoachNote } from "@/lib/training/coach";

/** What the coach brings up. Notes that lead somewhere are links. */
export function CoachNotes({ notes }: { notes: readonly CoachNote[] }) {
  return (
    <ul className="divide-y divide-border">
      {notes.map((note) => {
        const body = (
          <>
            <NoteMark tone={note.tone} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{note.title}</span>
              <span className="block text-sm text-muted">{note.text}</span>
            </span>
          </>
        );
        return (
          <li key={note.title}>
            {note.href ? (
              <Link href={note.href} className="flex gap-3 py-3">
                {body}
              </Link>
            ) : (
              <div className="flex gap-3 py-3">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
