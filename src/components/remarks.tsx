type Tone = "good" | "watch" | "act";

/** What the coach makes of one session or day. The mark's shape tells warnings apart, not only its color. */
export function Remarks({ remarks }: { remarks: readonly { tone: Tone; text: string }[] }) {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {remarks.map((remark) => (
        <li key={remark.text} className="flex gap-2.5">
          <NoteMark tone={remark.tone} />
          <span>{remark.text}</span>
        </li>
      ))}
    </ul>
  );
}

const MARK = {
  good: { color: "text-easy", label: "Tốt", path: "m5 12.5 4.5 4.5L19 7.5" },
  watch: { color: "text-intense", label: "Lưu ý", path: "M12 4 3 19.5h18zM12 10v4.5M12 17.2v.1" },
  act: { color: "text-accent", label: "Cần làm", path: "M5 12h13M12.5 6.5 18 12l-5.5 5.5" },
} as const satisfies Record<Tone, object>;

export function NoteMark({ tone }: { tone: Tone }) {
  const { color, label, path } = MARK[tone];
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label={label}
      className={`mt-0.5 h-4 w-4 shrink-0 ${color}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
