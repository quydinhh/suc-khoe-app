"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  adjustSpeed,
  elapsedSeconds,
  pauseRun,
  resumeRun,
  seekRun,
  setVoice,
  stopRun,
  useLiveRun,
  useVoice,
  type LiveRun,
} from "@/lib/run-timer";
import { useNoStepBack } from "@/lib/back-steps";
import { beep, speak, unlockSound } from "@/lib/sound";
import { clock, formatLength, formatSpeed, locate, paceName, PACE_TEXT, stagesFor, timeline, totalSeconds, type Segment } from "@/lib/training/run";
import { useKeepAwake } from "@/lib/use-keep-awake";
import { SessionFigure } from "./figure";
import { RunProfile } from "./run-profile";
import { ButtonLink } from "./ui";

/** Seconds before a change of speed that the next one is announced: a treadmill needs time to follow. */
const NOTICE = 6;

/** What has been sounded so far: the segment, whether its end was announced and the last countdown beep. */
type Announced = { index: number; noticed: boolean; tick: number };

/** Sounds whatever is due at this point of the run and returns what has been sounded. */
function announce(past: Announced, run: LiveRun, segments: readonly Segment[], at: ReturnType<typeof locate>, voice: boolean): Announced {
  const index = at?.index ?? segments.length;
  if (index !== past.index) {
    // The first look at a run, which may be a reload, is no change of speed.
    if (past.index !== -1) {
      beep(at ? "go" : "done");
      navigator.vibrate?.(200);
      if (!at && voice) speak("Xong bài chạy");
    }
    return { index, noticed: false, tick: 0 };
  }
  if (!at) return past;

  const next = segments.at(index + 1);
  const left = Math.ceil(at.left);
  const notice = left <= NOTICE && next !== undefined && !past.noticed;
  if (notice && voice) {
    const tilt = next.incline === segments[index].incline ? "" : `, chỉnh dốc ${next.incline} phần trăm`;
    speak(`Chuẩn bị ${paceName(run.kind, next.pace)}, ${formatSpeed(run.speeds[next.pace])}${tilt}`);
  }
  const tick = left <= 3 && left !== past.tick;
  if (tick) beep("tick");
  return { index, noticed: past.noticed || notice, tick: tick ? left : past.tick };
}

/** The treadmill run in progress, over every screen until it is ended. */
export function RunScreen() {
  const run = useLiveRun();
  // Stepping back would only change the screen behind it.
  useNoStepBack(run !== null);
  if (!run) return null;
  return <Live run={run} />;
}

function Live({ run }: { run: LiveRun }) {
  const segments = timeline(stagesFor(run.kind, run.size));
  const [now, setNow] = useState(() => Date.now());
  const voice = useVoice();
  const announced = useRef<Announced>({ index: -1, noticed: false, tick: 0 });

  const elapsed = elapsedSeconds(run, now);
  const position = locate(segments, elapsed);
  const paused = run.pausedAt !== null;
  useKeepAwake(!paused && position !== null);

  const tick = useEffectEvent(() => {
    const instant = Date.now();
    setNow(instant);
    if (!paused) announced.current = announce(announced.current, run, segments, locate(segments, elapsedSeconds(run, instant)), voice);
  });

  useEffect(() => {
    const timer = setInterval(() => tick(), 200);
    return () => clearInterval(timer);
  }, []);

  if (!position) return <Finished day={run.day} minutes={Math.round(totalSeconds(segments) / 60)} />;

  const { index } = position;
  const segment = segments[index];
  const next = segments.at(index + 1);
  const left = Math.ceil(position.left);
  const name = paceName(run.kind, segment.pace);
  const speed = run.speeds[segment.pace];
  const tilts = next !== undefined && next.incline !== segment.incline;
  const soon = next !== undefined && left <= NOTICE;

  /** Shows the result of a tap at once instead of at the next tick, so the next tap starts from there. */
  const control = (action: () => void) => () => {
    action();
    setNow(Date.now());
  };

  const kmh = formatSpeed(speed);

  return (
    <section role="dialog" aria-modal="true" aria-label="Đang chạy" className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-stage on-stage">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between gap-3 px-5 pt-(--stage-top) short:gap-2 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p className="font-semibold">{stageLabel(segment)}</p>
          <button
            type="button"
            aria-pressed={voice}
            onClick={() => setVoice(!voice)}
            className="h-11 shrink-0 rounded-full bg-fill px-4 text-sm font-semibold"
          >
            Đọc tốc độ: {voice ? "bật" : "tắt"}
          </button>
        </div>

        <div className="relative">
          <SessionFigure session="match_sim" />
          <div className="relative">
            <p className="flex items-end gap-2">
              <span className={`display text-action tabular-nums ${kmh.length > 2 ? "text-[min(7rem,27vw)] leading-[0.9]" : "text-[min(9.4rem,36vw)] leading-[0.8]"}`}>{kmh}</span>
              <span className="text-xl font-semibold">km/h</span>
            </p>
            <p className="mt-3 display text-[2.5rem] leading-11 uppercase">{name}</p>
            <p className="text-muted">{run.kind === "hill" ? `Dốc ${segment.incline}%` : PACE_TEXT[segment.pace].feel}</p>
          </div>
        </div>

        <p role="timer" className="display text-[min(9.25rem,34vw)] leading-[0.86] tabular-nums short:text-[min(7rem,26vw)]">
          {clock(left)}
        </p>

        <div className={`rounded-[22px] px-4 py-3 ${soon ? "bg-action text-action-foreground" : "bg-surface"}`}>
          <p className="text-sm font-semibold">{soon ? "Bấm máy ngay" : "Tiếp theo"}</p>
          <p className="text-2xl font-bold">{next ? `${paceName(run.kind, next.pace)} ${formatSpeed(run.speeds[next.pace])} km/h` : "Kết thúc"}</p>
          <p className="text-sm">
            {tilts ? <strong>chỉnh dốc {next.incline}%, </strong> : null}
            {next ? `trong ${formatLength(next.seconds)}` : "Đoạn cuối cùng"}
          </p>
        </div>

        <div>
          <RunProfile segments={segments} speeds={run.speeds} current={index} className="h-14 short:hidden" />
          <p className="mt-1.5 text-right text-sm text-muted tabular-nums">còn {clock(Math.max(0, Math.ceil(totalSeconds(segments) - elapsed)))}</p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <Control onClick={control(() => adjustSpeed(segment.pace, -1))} label={`Giảm tốc độ ${name}`}>
              −0,5 km/h
            </Control>
            <Control onClick={control(() => adjustSpeed(segment.pace, 1))} label={`Tăng tốc độ ${name}`}>
              +0,5 km/h
            </Control>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {/* Early in a segment "back" means the one before, like on a music player. */}
            <Control onClick={control(() => seekRun(elapsed - segment.startsAt > 3 || index === 0 ? segment.startsAt : segments[index - 1].startsAt))}>
              Lùi lại
            </Control>
            {paused ? (
              <Control
                strong
                onClick={control(() => {
                  // After a reload the browser wants a new tap before it plays sound.
                  unlockSound();
                  resumeRun();
                })}
              >
                Chạy tiếp
              </Control>
            ) : (
              <Control strong onClick={control(pauseRun)}>
                Tạm dừng
              </Control>
            )}
            <Control onClick={control(() => seekRun(segment.startsAt + segment.seconds))}>Qua đoạn</Control>
          </div>
          {paused ? <Control onClick={stopRun}>Kết thúc buổi chạy</Control> : null}
        </div>
      </div>
    </section>
  );
}

function stageLabel({ stage, round, rounds }: Segment): string {
  return rounds > 1 ? `${stage}, vòng ${round}/${rounds}` : stage;
}

function Control({ onClick, label, strong = false, children }: { onClick: () => void; label?: string; strong?: boolean; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`h-14 rounded-2xl font-semibold short:h-12 transition-transform active:scale-[0.97] ${strong ? "bg-foreground text-background" : "bg-fill"}`}
    >
      {children}
    </button>
  );
}

function Finished({ day, minutes }: { day: string; minutes: number }) {
  return (
    <section role="dialog" aria-modal="true" aria-label="Chạy xong" className="fixed inset-0 z-50 flex flex-col justify-center overflow-y-auto bg-stage px-5 on-stage">
      <div className="mx-auto w-full max-w-md">
        <p className="display text-[4rem] leading-16 text-accent uppercase">Xong bài chạy</p>
        <p className="mt-3 text-lg">{minutes} phút. Kết thúc trên đồng hồ rồi gửi ảnh buổi chạy nhé.</p>
        <ButtonLink href={`/workouts/match_sim?day=${day}`} replace onClick={stopRun} className="mt-8">
          Đóng
        </ButtonLink>
      </div>
    </section>
  );
}
