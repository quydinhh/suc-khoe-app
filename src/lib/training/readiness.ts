import { addDays, formatDurationVi } from "@/lib/dates";
import { isHighIntensity, type Session } from "@/lib/plan/sessions";
import { GUIDES } from "./guides";

export type ReadinessBand = { min: number; label: string; tone: "good" | "fair" | "low" };

/** The bands Huawei Health uses for its physical readiness score. */
const BANDS: readonly ReadinessBand[] = [
  { min: 90, label: "Rất tốt", tone: "good" },
  { min: 80, label: "Tốt", tone: "good" },
  { min: 70, label: "Trung bình", tone: "fair" },
  { min: 60, label: "Thấp", tone: "low" },
  { min: 0, label: "Cần chú ý", tone: "low" },
];

export function readinessBand(score: number): ReadinessBand {
  return BANDS.find((band) => score >= band.min) ?? BANDS[BANDS.length - 1];
}

/** Said by the owner only when the numbers miss something. */
export const FEELINGS = ["tired", "pain"] as const;
export type Feeling = (typeof FEELINGS)[number];

export type MorningState = {
  readiness: number | null;
  sleepMinutes: number | null;
  feeling: Feeling | null;
  /** Trained hard on both of the last two days. */
  strained: boolean;
  /** A match or match-like run is not two days ago yet. */
  heavyLegs: boolean;
  /** HRV and resting heart rate are both worse than usual. */
  unusual: boolean;
};

/**
 * Performance drops measurably after six hours of sleep or less (Craven et al.
 * 2022). How far to hold back below that is a coach's habit: the study has no
 * separate figures for shorter nights.
 */
const SHORT_NIGHT = 6 * 60;
const VERY_SHORT_NIGHT = 5 * 60;
const HARDLY_SLEPT = 4 * 60;
/** Strength work, matches and match-like runs, on the guides' scale from 0 to 3. */
const HARD_LOAD = 2;

type TrainedDay = { day: string; session: Session; busy: boolean; done: boolean };

/** What is known about the owner today, without asking them to rate anything. */
export function morningState(
  day: string,
  checkin: { readiness: number | null; sleepMinutes: number | null; feeling: Feeling | null } | undefined,
  days: readonly TrainedDay[],
  { heavyLegs, unusual }: Pick<MorningState, "heavyLegs" | "unusual">,
): MorningState {
  const strained = [-1, -2].every((offset) => {
    const row = days.find((candidate) => candidate.day === addDays(day, offset));
    return row !== undefined && row.done && !row.busy && GUIDES[row.session].load >= HARD_LOAD;
  });
  return { readiness: checkin?.readiness ?? null, sleepMinutes: checkin?.sleepMinutes ?? null, feeling: checkin?.feeling ?? null, strained, heavyLegs, unusual };
}

/** From training as planned down to leaving it for another day. */
const LEVELS = ["full", "steady", "reduced", "recover"] as const;
export type AdviceLevel = (typeof LEVELS)[number];

export type Advice = {
  level: AdviceLevel;
  title: string;
  text: string;
  /** What the level is based on. */
  reason: string;
  /** When to stop or see a doctor. */
  warning: string | null;
  /** What to do instead, when the advice is to leave the session out. */
  instead: "zone2" | "rest" | null;
};

/**
 * The watch's score sets the level and a short night caps it. No maker has
 * published how its score is worked out, let alone validated it (Doherty et
 * al. 2025), and how athletes say they feel tracks training load better than
 * objective measures do (Saw et al. 2016). So the owner can always lower the
 * level with one tap. Two hard days in a row hold the weights where they are,
 * and legs that are still heavy hold back a match or run; those rules are a
 * coach's habit, not a finding. So do HRV and resting heart rate that are both
 * worse than usual, but only without a score, which already has them in it.
 */
function levelFor({ readiness, sleepMinutes, feeling, strained, heavyLegs, unusual }: MorningState): AdviceLevel | null {
  if (readiness === null && sleepMinutes === null && feeling === null && !strained && !heavyLegs && !unusual) return null;

  let index = readiness === null || readiness >= 80 ? 0 : readiness >= 70 ? 1 : readiness >= 60 ? 2 : 3;
  if (strained || heavyLegs || (unusual && readiness === null)) index = Math.max(index, 1);
  if (sleepMinutes !== null) index = Math.max(index, sleepMinutes < HARDLY_SLEPT ? 3 : sleepMinutes < VERY_SHORT_NIGHT ? 2 : sleepMinutes <= SHORT_NIGHT ? 1 : 0);
  if (feeling === "tired") index = Math.max(index + 1, 2);
  if (feeling === "pain") index = LEVELS.length - 1;
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}

/** The days whose own numbers called for less, so that lifting less then is no step back. */
export function tiredDays(checkins: readonly ({ day: string } & Pick<MorningState, "readiness" | "sleepMinutes" | "feeling">)[]): ReadonlySet<string> {
  const tired = checkins.filter(({ day, ...checkin }) => {
    const level = levelFor(morningState(day, checkin, [], { heavyLegs: false, unusual: false }));
    return level === "reduced" || level === "recover";
  });
  return new Set(tired.map(({ day }) => day));
}

const FEELING_TEXT: Record<Feeling, string> = { tired: "Bạn thấy mệt", pain: "Bạn đang đau" };

/** The facts behind the level, so it never looks like a guess. */
function reasonFor({ readiness, sleepMinutes, feeling, strained, heavyLegs, unusual }: MorningState): string {
  return [
    feeling === null ? null : FEELING_TEXT[feeling],
    readiness === null ? null : `Sẵn sàng ${readiness}`,
    sleepMinutes === null ? null : `Ngủ ${formatDurationVi(sleepMinutes)}`,
    strained ? "Hai ngày liền tập nặng" : null,
    heavyLegs ? "Chân chưa hồi hết" : null,
    unusual && readiness === null ? "HRV thấp và nhịp tim nghỉ cao hơn thường lệ" : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

const TITLE: Record<AdviceLevel, string> = {
  full: "Tập đủ như lịch",
  steady: "Tập như lịch, không tăng tạ",
  reduced: "Tập nhẹ hơn lịch",
  recover: "Ưu tiên hồi phục",
};

const STEADY_TITLE = { easy: TITLE.full, intense: "Tập như lịch, giữ sức một chút" };

const STRENGTH: Record<AdviceLevel, string> = {
  full: "Mỗi hiệp dừng khi còn làm thêm được 2–3 lần.",
  steady: "Giữ mức tạ lần trước, dừng khi còn 3 lần.",
  reduced: "Đã bớt một hiệp và 10% tạ mỗi bài. Bỏ phần bổ trợ.",
  recover: "Nên đổi hôm nay sang Zone 2 nhẹ.",
};

const FOOTBALL: Record<AdviceLevel, string> = {
  full: "Khởi động đủ rồi chơi hết sức.",
  steady: "Khởi động đủ, chia sức cho cả trận.",
  reduced: "Khởi động kỹ, xin ra nghỉ nhiều lượt.",
  recover: "Nên bỏ trận này, hoặc chỉ vào sân ít phút.",
};

const MATCH_SIM: Record<AdviceLevel, string> = {
  full: "Chạy đủ bài.",
  steady: "Chạy đủ bài, không tăng tốc.",
  reduced: "Đã rút bài còn một nửa, chậm hơn lần trước 1 km/h.",
  recover: "Nên đổi hôm nay sang Zone 2 nhẹ hoặc nghỉ.",
};

const EASY: Record<AdviceLevel, string> = {
  full: "Giữ mức vẫn nói chuyện được.",
  steady: "Giữ mức vẫn nói chuyện được.",
  reduced: "Rút còn 20–30 phút.",
  recover: "Đi bộ 20 phút là đủ.",
};

const STOP = "Đau nhói, chóng mặt hoặc tức ngực thì dừng tập.";
const PAIN = "Tránh bài làm chỗ đau nặng hơn. Vài ngày không giảm thì đi khám.";

/** What this morning's numbers mean for the planned session, or null when there is nothing to go on. */
export function trainingAdvice(session: Session, morning: MorningState): Advice | null {
  // Lifting keeps its level: a match on Thursday would otherwise rule out more weight every Friday.
  const state = { ...morning, heavyLegs: morning.heavyLegs && isHighIntensity(session) };
  const level = levelFor(state);
  if (level === null || session === "rest") return null;

  const tone = GUIDES[session].tone;
  const text =
    tone === "strength" ? STRENGTH[level] : session === "football" ? FOOTBALL[level] : session === "match_sim" ? MATCH_SIM[level] : EASY[level];
  // Only lifting has weights to hold back.
  const title = level === "steady" && tone !== "strength" ? STEADY_TITLE[tone === "easy" ? "easy" : "intense"] : TITLE[level];
  return {
    level,
    title,
    text,
    reason: reasonFor(state),
    warning: state.feeling === "pain" ? PAIN : level === "recover" ? STOP : null,
    instead: level !== "recover" || tone === "easy" ? null : session === "football" ? "rest" : "zone2",
  };
}
