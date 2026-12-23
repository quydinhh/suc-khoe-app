/** Everything a day can hold. Order is the order the planner tries them in. */
export const SESSIONS = ["strength_a", "strength_b", "football", "match_sim", "zone2", "rest"] as const;
export type Session = (typeof SESSIONS)[number];

/**
 * Sessions that can go on any open day. A match is not one of them: it is
 * booked on a day, not chosen for it.
 */
export const FREE_SESSIONS = ["strength_a", "strength_b", "match_sim", "zone2", "rest"] as const satisfies readonly Session[];
export type FreeSession = (typeof FREE_SESSIONS)[number];

/** How a coaching day affects the owner's own training. */
export const COACH_DAY_MODES = ["normal", "light", "none"] as const;
export type CoachDayMode = (typeof COACH_DAY_MODES)[number];

export function isSession(value: unknown): value is Session {
  return typeof value === "string" && (SESSIONS as readonly string[]).includes(value);
}

export function isFreeSession(value: unknown): value is FreeSession {
  return typeof value === "string" && (FREE_SESSIONS as readonly string[]).includes(value);
}

export function isCoachDayMode(value: unknown): value is CoachDayMode {
  return typeof value === "string" && (COACH_DAY_MODES as readonly string[]).includes(value);
}

export const SESSION_LABEL: Record<Session, string> = {
  strength_a: "Strength A",
  strength_b: "Strength B",
  football: "Đá banh",
  match_sim: "Chạy mô phỏng trận",
  zone2: "Zone 2 + giãn cơ",
  rest: "Nghỉ",
};

export const SESSION_DETAIL: Record<Session, string> = {
  strength_a: "Squat, bench press, RDL, lat pulldown. RPE 7–8.",
  strength_b: "Split squat, hip thrust, shoulder press, row, Copenhagen plank.",
  football: "Trận sân 5. Tính là một buổi cường độ cao.",
  match_sim: "Chạy biến tốc trên máy thay cho trận đấu.",
  zone2: "Chạy nhẹ hoặc đạp xe 30–45 phút, vẫn nói chuyện được.",
  rest: "Nghỉ hẳn hoặc đi bộ nhẹ.",
};

export const COACH_DAY_MODE_LABEL: Record<CoachDayMode, string> = {
  normal: "Vẫn xếp buổi tập bình thường",
  light: "Chỉ xếp Zone 2 hoặc nghỉ",
  none: "Không xếp buổi tập nào",
};

/** High-intensity work: a match or the run that replaces one. */
export function isHighIntensity(session: Session): session is "football" | "match_sim" {
  return session === "football" || session === "match_sim";
}

export function isStrength(session: Session): session is "strength_a" | "strength_b" {
  return session === "strength_a" || session === "strength_b";
}
