import type { Session } from "@/lib/plan/sessions";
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

export type MorningState = { readiness: number | null; energy: number | null; soreness: number | null };

/** From training as planned down to leaving it for another day. */
const LEVELS = ["full", "steady", "reduced", "recover"] as const;
export type AdviceLevel = (typeof LEVELS)[number];

export type Advice = {
  level: AdviceLevel;
  title: string;
  text: string;
  /** Offer to turn today into an easy day. */
  offerEasy: boolean;
};

function levelFor({ readiness, energy, soreness }: MorningState): AdviceLevel | null {
  if (readiness === null && energy === null && soreness === null) return null;

  let index = 0;
  if (readiness !== null) index = readiness >= 80 ? 0 : readiness >= 70 ? 1 : readiness >= 60 ? 2 : 3;
  // How the owner feels can only lower the day, never overrule a poor score.
  const drained = energy === 1 || soreness === 5;
  const tired = energy === 2 || soreness === 4;
  if (drained) index = Math.max(index, 3);
  else if (tired) index = Math.max(index + (readiness === null ? 0 : 1), 2);
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}

const TITLE: Record<AdviceLevel, string> = {
  full: "Tập đủ như lịch",
  steady: "Tập như lịch, không tăng tạ",
  reduced: "Tập nhẹ hơn lịch",
  recover: "Ưu tiên hồi phục",
};

const STEADY_TITLE = { easy: TITLE.full, intense: "Tập như lịch, giữ sức một chút" };

const STRENGTH: Record<AdviceLevel, string> = {
  full: "Làm đủ giáo án ở RPE 7–8, theo mức tạ đề xuất ở từng bài.",
  steady: "Làm đủ giáo án, giữ mức tạ của lần trước và dừng ở RPE 7.",
  reduced: "Bớt một hiệp và khoảng 10% tạ ở mỗi bài chính, dừng ở RPE 6–7 và bỏ phần bổ trợ.",
  recover: "Đổi hôm nay sang Zone 2 nhẹ, app sẽ xếp lại buổi tạ nếu tuần còn chỗ.",
};

const FOOTBALL: Record<AdviceLevel, string> = {
  full: "Khởi động đủ rồi chơi hết sức.",
  steady: "Khởi động đủ 15–20 phút, chia sức cho cả trận.",
  reduced: "Khởi động kỹ hơn, xin ra nghỉ nhiều lượt và hạn chế nước rút liên tục.",
  recover: "Cân nhắc bỏ trận này. Nếu vẫn đá thì vào sân ít phút và chơi nhẹ.",
};

const MATCH_SIM: Record<AdviceLevel, string> = {
  full: "Chạy đủ bài theo tốc độ app đề xuất.",
  steady: "Chạy đủ bài, app đã giảm tốc độ đi 0,5 km/h.",
  reduced: "App đã rút bài còn một nửa và giảm 1 km/h.",
  recover: "Đổi hôm nay sang Zone 2 nhẹ hoặc nghỉ.",
};

const EASY: Record<AdviceLevel, string> = {
  full: "30–45 phút ở mức vẫn nói chuyện được.",
  steady: "30–45 phút ở mức vẫn nói chuyện được.",
  reduced: "Rút còn 20–30 phút, chọn đạp xe hoặc đi bộ.",
  recover: "Đi bộ 20 phút và giãn cơ là đủ.",
};

/** What this morning's numbers mean for the planned session, or null when there is nothing to go on. */
export function trainingAdvice(session: Session, state: MorningState): Advice | null {
  const level = levelFor(state);
  if (level === null || session === "rest") return null;

  const tone = GUIDES[session].tone;
  const text =
    tone === "strength" ? STRENGTH[level] : session === "football" ? FOOTBALL[level] : session === "match_sim" ? MATCH_SIM[level] : EASY[level];
  // Only lifting has weights to hold back.
  const title = level === "steady" && tone !== "strength" ? STEADY_TITLE[tone === "easy" ? "easy" : "intense"] : TITLE[level];
  return { level, title, text, offerEasy: level === "recover" && (tone === "strength" || session === "match_sim") };
}
