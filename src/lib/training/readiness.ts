import { daysBetween, formatDurationVi } from "@/lib/dates";
import { isHighIntensity, isStrength, type Session } from "@/lib/plan/sessions";
import { GUIDES, type Tone } from "./guides";
import { easyDays, easyDaysAfter, illnessOn, type Illness } from "./illness";

export type ReadinessBand = { min: number; label: string; tone: "good" | "fair" | "low" };

/** The bands Huawei Health uses for its physical readiness score. */
export const READINESS_BANDS: readonly ReadinessBand[] = [
  { min: 90, label: "Rất tốt", tone: "good" },
  { min: 80, label: "Tốt", tone: "good" },
  { min: 70, label: "Trung bình", tone: "fair" },
  { min: 60, label: "Thấp", tone: "low" },
  { min: 0, label: "Cần chú ý", tone: "low" },
];

export function readinessBand(score: number): ReadinessBand {
  return READINESS_BANDS.find((band) => score >= band.min) ?? READINESS_BANDS[READINESS_BANDS.length - 1];
}

/** Said by the owner only when the numbers miss something. */
export const FEELINGS = ["tired", "pain", "sick", "well"] as const;
export type Feeling = (typeof FEELINGS)[number];

export type MorningState = {
  readiness: number | null;
  sleepMinutes: number | null;
  feeling: Feeling | null;
  /** Trained hard on both of the last two days. */
  strained: boolean;
  /** A match or match-like run is not two days ago yet. */
  heavyLegs: boolean;
  /** The plan has a match or match-like run tomorrow. */
  hardTomorrow: boolean;
  /** HRV and resting heart rate are both worse than usual. */
  unusual: boolean;
  /** Days since the pain began, today included. 0 without pain. */
  painDays: number;
  /** An illness, or the first days after one. */
  illness: Illness | null;
};

/**
 * Performance drops measurably after six hours of sleep or less (Craven et al.
 * 2022). How far to hold back below that is a coach's habit: the study has no
 * separate figures for shorter nights.
 */
const SHORT_NIGHT = 6 * 60;
const VERY_SHORT_NIGHT = 5 * 60;
const HARDLY_SLEPT = 4 * 60;

/** What is known about the owner today, without asking them to rate anything. */
export function morningState(
  day: string,
  checkins: readonly ({ day: string } & Pick<MorningState, "readiness" | "sleepMinutes" | "feeling">)[],
  body: Pick<MorningState, "strained" | "heavyLegs" | "hardTomorrow" | "unusual">,
): MorningState {
  const checkin = checkins.find((row) => row.day === day);
  return { readiness: checkin?.readiness ?? null, sleepMinutes: checkin?.sleepMinutes ?? null, feeling: checkin?.feeling ?? null, painDays: painDays(day, checkins), illness: illnessOn(day, checkins), ...body };
}

/** The buttons only show before training, so one day without a word does not mean that the pain was gone. */
const PAIN_GAP = 2;

/** How many days the pain reported on `day` has lasted, or 0 without any. */
export function painDays(day: string, checkins: readonly { day: string; feeling: Feeling | null }[]): number {
  let first = day;
  const reported = checkins.filter((row) => row.feeling === "pain" && row.day <= day).map((row) => row.day).sort().reverse();
  if (reported[0] !== day) return 0;
  for (const earlier of reported) {
    if (daysBetween(earlier, first) > PAIN_GAP) break;
    first = earlier;
  }
  return daysBetween(first, day) + 1;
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

/** After an illness the body is tried at an easy effort first (IOC consensus 2022). How many days each kind waits is a convention. */
const DAYS_TO_WAIT: Record<Tone, number> = { rest: 0, easy: 0, strength: 1, intense: 2 };

/**
 * The watch's score sets the level and a short night caps it. No maker has
 * published how its score is worked out, let alone validated it (Doherty et
 * al. 2025), and how athletes say they feel tracks training load better than
 * objective measures do (Saw et al. 2016). So the owner can always lower the
 * level with one tap. Two hard days in a row hold the weights where they are,
 * and legs that are still heavy hold back a match or run; those rules are a
 * coach's habit, not a finding. So do HRV and resting heart rate that are both
 * worse than usual, but only without a score, which already has them in it.
 * An illness rules training out, and the days after it stay light.
 */
function levelFor({ readiness, sleepMinutes, feeling, strained, heavyLegs, unusual, illness }: MorningState, tone: Tone = "easy"): AdviceLevel | null {
  if (readiness === null && sleepMinutes === null && feeling === null && !strained && !heavyLegs && !unusual && !illness) return null;

  let index = readiness === null || readiness >= 80 ? 0 : readiness >= 70 ? 1 : readiness >= 60 ? 2 : 3;
  if (strained || heavyLegs || (unusual && readiness === null)) index = Math.max(index, 1);
  if (sleepMinutes !== null) index = Math.max(index, sleepMinutes < HARDLY_SLEPT ? 3 : sleepMinutes < VERY_SHORT_NIGHT ? 2 : sleepMinutes <= SHORT_NIGHT ? 1 : 0);
  if (feeling === "tired") index = Math.max(index + 1, 2);
  if (feeling === "pain") index = LEVELS.length - 1;
  if (illness) index = Math.max(index, illness.back === null || illness.back <= DAYS_TO_WAIT[tone] ? LEVELS.length - 1 : 2);
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}

/** The days whose own numbers called for less, so that lifting less then is no step back. */
export function tiredDays(checkins: readonly ({ day: string } & Pick<MorningState, "readiness" | "sleepMinutes" | "feeling">)[]): ReadonlySet<string> {
  const tired = checkins.filter((checkin) => {
    const level = levelFor({ ...checkin, strained: false, heavyLegs: false, hardTomorrow: false, unusual: false, painDays: 0, illness: null });
    return level === "reduced" || level === "recover";
  });
  return new Set([...tired.map(({ day }) => day), ...easyDays(checkins)]);
}

const FEELING_TEXT: Record<Feeling, string | null> = { tired: "Bạn thấy mệt", pain: "Bạn đang đau", sick: null, well: null };

/** The facts behind the level, so it never looks like a guess. */
function reasonFor({ readiness, sleepMinutes, feeling, strained, heavyLegs, unusual, illness }: MorningState): string {
  return [
    illness?.back ? `Tập nhẹ sau ốm, ngày ${illness.back}/${easyDaysAfter(illness)}` : null,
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

/** Reps to leave with leg exercises that have a hard day right before or after them: the careful end of what every set leaves. */
export const legReserve = (light: boolean) => (light ? 4 : 3);

const STRENGTH: Record<AdviceLevel, string> = {
  full: "Mỗi hiệp dừng khi còn làm thêm được 2–3 lần.",
  steady: "Giữ mức tạ lần trước, dừng khi còn 3 lần.",
  reduced: "Đã bớt một hiệp và 10% tạ mỗi bài. Bỏ phần bổ trợ.",
  recover: "Nên đổi hôm nay sang Zone 2 nhẹ.",
};

/** The same with legs to spare. A steady day already stops there with every lift. */
const SPARE_LEGS: Record<AdviceLevel, string> = {
  ...STRENGTH,
  full: `Mỗi hiệp dừng khi còn làm thêm được 2–3 lần, bài chân ${legReserve(false)} lần.`,
  reduced: `${STRENGTH.reduced} Bài chân dừng khi còn ${legReserve(false)} lần.`,
};

/** The light week of a cycle has lighter sessions of its own. What an ordinary week says would ask for more than they do. */
const LIGHT_STRENGTH: Record<AdviceLevel, string> = {
  ...STRENGTH,
  full: "Tuần nhẹ: dừng khi còn làm thêm được 4 lần.",
  steady: "Tuần nhẹ: dừng khi còn làm thêm được 4 lần.",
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

const LIGHT_MATCH_SIM: Record<AdviceLevel, string> = {
  ...MATCH_SIM,
  full: "Tuần nhẹ: chạy nửa bài, giữ tốc độ cũ.",
  steady: "Tuần nhẹ: chạy nửa bài, giữ tốc độ cũ.",
};

const EASY: Record<AdviceLevel, string> = {
  full: "Giữ mức vẫn nói chuyện được.",
  steady: "Giữ mức vẫn nói chuyện được.",
  reduced: "Rút còn 20–30 phút.",
  recover: "Đi bộ 20 phút là đủ.",
};

const STOP = "Đau nhói, chóng mặt hoặc tức ngực thì dừng tập.";
const PAIN = "Tránh bài làm chỗ đau nặng hơn. Sưng to hoặc không trụ được chân thì đi khám ngay.";
/** Rest and care for two to three days come first, and pain that is no better after it is worth a doctor's look (NHS). The exact day is a convention. */
const LASTING_PAIN_DAYS = 4;

function painWarning(days: number): string {
  return days < LASTING_PAIN_DAYS ? PAIN : `Đã đau ${days} ngày, nên đi khám. Tránh bài làm chỗ đau nặng hơn.`;
}

/** Flu that is no better after a week is worth a doctor's look (NHS). */
const LONG_ILLNESS_DAYS = 7;

/** What to do while ill. Nothing about training: that waits until the owner is well. */
export function illnessAdvice(days: number): Advice {
  const urgent = "Khó thở hoặc tức ngực thì đi khám ngay.";
  return {
    level: "recover",
    title: "Nghỉ hẳn khi đang ốm",
    text: "Ngủ nhiều, uống đủ nước. Khỏe lại rồi mới tập.",
    reason: `Ngày ốm thứ ${days}`,
    warning: days > LONG_ILLNESS_DAYS ? `Đã ốm ${days} ngày, nên đi khám. ${urgent}` : urgent,
    instead: "rest",
  };
}

/** What this morning's numbers mean for the planned session, or null when there is nothing to go on. `light` is the light week of a cycle. */
export function trainingAdvice(session: Session, morning: MorningState, light: boolean): Advice | null {
  // Lifting keeps its level: a match on Thursday would otherwise rule out more weight every Friday.
  const state = { ...morning, heavyLegs: morning.heavyLegs && isHighIntensity(session) };
  const tone = GUIDES[session].tone;
  const level = levelFor(state, tone);
  // The light week leaves enough with every lift already.
  const legs = light || !isStrength(session) ? null : morning.heavyLegs ? "Chân chưa hồi hết" : morning.hardTomorrow ? "Mai có buổi nặng" : null;
  if (session === "rest") return null;
  if (level === null) {
    return legs && { level: "full", title: "Giữ sức cho chân", text: `Bài chân dừng khi còn làm thêm được ${legReserve(light)} lần.`, reason: legs, warning: null, instead: null };
  }
  if (state.illness?.back === null) return illnessAdvice(state.illness.days);

  const texts =
    tone === "strength" ? (light ? LIGHT_STRENGTH : legs ? SPARE_LEGS : STRENGTH) : session === "football" ? FOOTBALL : session === "match_sim" ? (light ? LIGHT_MATCH_SIM : MATCH_SIM) : EASY;
  // Only lifting has weights to hold back.
  const title = level === "steady" && tone !== "strength" ? STEADY_TITLE[tone === "easy" ? "easy" : "intense"] : TITLE[level];
  return {
    level,
    title,
    text: texts[level],
    reason: legs && level !== "recover" ? `${reasonFor(state)} · ${legs}` : reasonFor(state),
    warning: state.feeling === "pain" ? painWarning(state.painDays) : level === "recover" || state.illness ? STOP : null,
    instead: level !== "recover" || tone === "easy" ? null : session === "football" ? "rest" : "zone2",
  };
}
