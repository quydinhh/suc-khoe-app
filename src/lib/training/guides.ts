import { isStrength, type Session } from "@/lib/plan/sessions";
import { stageOf, type Cycle } from "./cycle";
import type { ExerciseId } from "./exercises";
import { LOADS } from "./loads";

/** Kind of strain a session puts on the body. Decides its color everywhere in the app. */
export type Tone = "strength" | "intense" | "easy" | "rest";

export type Step = { name: string; dose: string; detail?: string };

export type Alternative = { exercise: ExerciseId; when: string };

type Range = readonly [number, number];

/** How much of an exercise to do: 3 sets of 6–8 reps, 2 sets of 30 seconds a side. */
export type Target = {
  sets: number | Range;
  /** Reps, or seconds for a hold. */
  amount: number | Range;
  unit?: "seconds";
  /** The amount is per leg ("chân") or per side ("bên"). */
  side?: "chân" | "bên";
};

export type Prescription = {
  exercise: ExerciseId;
  target: Target;
  /** Pause between sets in seconds. */
  rest?: number | Range;
  /** Short addition to the target, such as "không tạ". */
  note?: string;
  alternatives?: readonly Alternative[];
  /** A main lift stays in every cycle, so that progress shows, and changes its rep range instead. */
  main?: true;
  /** Alternatives that take turns with the exercise, one per cycle. */
  rotation?: readonly ExerciseId[];
};

export type Block =
  | { kind: "steps"; title: string; meta?: string; note?: string; steps: readonly Step[] }
  | { kind: "exercises"; title: string; meta?: string; note?: string; items: readonly Prescription[] };

export type SessionGuide = {
  tone: Tone;
  /** 0 for rest to 3 for a match: the bar height in the week overview. */
  load: 0 | 1 | 2 | 3;
  /** Shortest and longest usual duration in minutes, or null when there is nothing to time. */
  minutes: readonly [number, number] | null;
  effort: string;
  blocks: readonly Block[];
};

/** Title of the block that makes up the session itself, as opposed to extras. */
const MAIN_BLOCK = "Bài chính";

const GYM_WARM_UP: Block = {
  kind: "steps",
  title: "Khởi động",
  meta: "8–10 phút",
  steps: [
    { name: "Đạp xe hoặc đi bộ dốc", dose: "5 phút", detail: "Nóng người, vẫn nói chuyện thoải mái." },
    { name: "Xoay hông, vai, cổ chân", dose: "10 lần mỗi khớp" },
    { name: "Squat không tạ", dose: "10 lần" },
    { name: "Cầu mông", dose: "10 lần", detail: "Siết mông 1 giây ở trên." },
    {
      name: "Hiệp nhẹ của bài đầu tiên",
      dose: "3 hiệp",
      detail: "Thanh không × 8, khoảng 50% tạ tập × 5, khoảng 75% × 3.",
    },
  ],
};

const GYM_COOL_DOWN: Block = {
  kind: "steps",
  title: "Thả lỏng",
  meta: "5 phút",
  steps: [
    { name: "Giãn gập hông (quỳ một gối)", dose: "45 giây mỗi bên" },
    { name: "Giãn đùi sau", dose: "45 giây mỗi bên" },
    { name: "Giãn ngực ở khung cửa", dose: "45 giây" },
  ],
};

export const GUIDES: Record<Session, SessionGuide> = {
  strength_a: {
    tone: "strength",
    load: 2,
    minutes: [55, 65],
    effort: "dừng khi còn 2–3 lần",
    blocks: [
      GYM_WARM_UP,
      {
        kind: "exercises",
        title: MAIN_BLOCK,
        items: [
          {
            exercise: "back-squat",
            main: true,
            target: { sets: 3, amount: [6, 8] },
            rest: [120, 180],
            alternatives: [
              { exercise: "front-squat", when: "Muốn thân đứng thẳng hơn, dùng tạ nhẹ hơn." },
              { exercise: "leg-press", when: "Hết giá squat hoặc lưng đang mỏi." },
            ],
          },
          {
            exercise: "bench-press",
            main: true,
            target: { sets: 3, amount: [6, 8] },
            rest: 120,
            alternatives: [
              { exercise: "dumbbell-bench-press", when: "Không có người đỡ tạ." },
              { exercise: "push-up", when: "Tập ở nhà." },
            ],
          },
          {
            exercise: "romanian-deadlift",
            main: true,
            target: { sets: 3, amount: 8 },
            rest: 120,
            alternatives: [
              { exercise: "dumbbell-romanian-deadlift", when: "Muốn nhẹ hơn cho lưng dưới." },
              { exercise: "back-extension", when: "Không còn thanh đòn trống." },
            ],
          },
          {
            exercise: "lat-pulldown",
            rotation: ["close-grip-pulldown"],
            target: { sets: 3, amount: [8, 10] },
            rest: [60, 90],
            alternatives: [
              { exercise: "pull-up", when: "Kéo được từ 6 cái trở lên." },
              { exercise: "close-grip-pulldown", when: "Vai khó chịu khi cầm rộng." },
            ],
          },
          {
            exercise: "dumbbell-curl",
            rotation: ["barbell-curl"],
            target: { sets: 2, amount: [10, 12] },
            rest: 60,
            alternatives: [{ exercise: "barbell-curl", when: "Hết tạ tay vừa sức." }],
          },
          {
            exercise: "triceps-pushdown",
            rotation: ["rope-pushdown"],
            target: { sets: 2, amount: [10, 12] },
            rest: 60,
            alternatives: [{ exercise: "rope-pushdown", when: "Cổ tay khó chịu với thanh thẳng." }],
          },
          {
            exercise: "plank",
            rotation: ["ab-rollout"],
            target: { sets: 3, amount: [45, 60], unit: "seconds" },
            rest: 45,
            alternatives: [{ exercise: "ab-rollout", when: "Giữ 60 giây đã thấy dễ." }],
          },
        ],
      },
      {
        kind: "exercises",
        title: "Bổ trợ cho sân 5",
        note: "Chọn một bài. Bỏ qua nếu mai có trận.",
        items: [
          {
            exercise: "lying-leg-curl",
            target: { sets: 2, amount: [10, 12] },
            rest: 60,
            note: "hoặc Nordic curl 2 × 5",
          },
          {
            exercise: "side-plank",
            target: { sets: 2, amount: 30, unit: "seconds", side: "bên" },
            rest: 45,
          },
          {
            exercise: "lateral-squat",
            target: { sets: 2, amount: 8, side: "bên" },
            rest: 60,
          },
        ],
      },
      GYM_COOL_DOWN,
    ],
  },

  strength_b: {
    tone: "strength",
    load: 2,
    minutes: [55, 65],
    effort: "dừng khi còn 2–3 lần",
    blocks: [
      GYM_WARM_UP,
      {
        kind: "exercises",
        title: MAIN_BLOCK,
        items: [
          {
            exercise: "bulgarian-split-squat",
            rotation: ["reverse-lunge"],
            target: { sets: 3, amount: 8, side: "chân" },
            rest: [90, 120],
            alternatives: [
              { exercise: "reverse-lunge", when: "Khó giữ thăng bằng." },
              { exercise: "step-up", when: "Gối khó chịu khi xuống sâu." },
            ],
          },
          {
            exercise: "hip-thrust",
            main: true,
            target: { sets: 3, amount: [8, 10] },
            rest: 90,
            alternatives: [{ exercise: "back-extension", when: "Không có ghế hoặc đệm lót thanh." }],
          },
          {
            exercise: "dumbbell-shoulder-press",
            main: true,
            target: { sets: 3, amount: [8, 10] },
            rest: [60, 90],
            alternatives: [{ exercise: "one-arm-shoulder-press", when: "Hết ghế tựa." }],
          },
          {
            exercise: "seated-cable-row",
            rotation: ["t-bar-row"],
            target: { sets: 3, amount: 10 },
            rest: [60, 90],
            alternatives: [{ exercise: "t-bar-row", when: "Máy cáp đang có người dùng." }],
          },
          {
            exercise: "hammer-curl",
            rotation: ["rope-hammer-curl"],
            target: { sets: 2, amount: [10, 12] },
            rest: 60,
            alternatives: [{ exercise: "rope-hammer-curl", when: "Muốn lực căng đều cả hiệp." }],
          },
          {
            exercise: "overhead-cable-triceps",
            target: { sets: 2, amount: [10, 12] },
            rest: 60,
            alternatives: [{ exercise: "rope-pushdown", when: "Vai khó chịu khi đưa tay qua đầu." }],
          },
          {
            exercise: "copenhagen-plank",
            target: { sets: [2, 3], amount: [20, 30], unit: "seconds", side: "bên" },
            rest: 45,
            alternatives: [
              { exercise: "adductor-machine", when: "Mới tập hoặc háng đang mỏi." },
              { exercise: "cable-adduction", when: "Muốn tập háng ở tư thế đứng." },
            ],
          },
          {
            exercise: "standing-calf-raise",
            rotation: ["seated-calf-raise"],
            target: { sets: 3, amount: [15, 20] },
            rest: 60,
            alternatives: [{ exercise: "seated-calf-raise", when: "Muốn tập phần bắp chân sâu." }],
          },
        ],
      },
      {
        kind: "exercises",
        title: "Bổ trợ cho sân 5",
        note: "Chọn một bài. Bỏ qua nếu mai có trận.",
        items: [
          {
            exercise: "step-up",
            target: { sets: 2, amount: 8, side: "chân" },
            rest: 60,
          },
          {
            exercise: "ab-rollout",
            target: { sets: 2, amount: 8 },
            rest: 60,
          },
          {
            exercise: "back-extension",
            target: { sets: 2, amount: 12 },
            rest: 60,
          },
        ],
      },
      GYM_COOL_DOWN,
    ],
  },

  football: {
    tone: "intense",
    load: 3,
    minutes: [75, 90],
    effort: "rất nặng",
    blocks: [
      {
        kind: "steps",
        title: "Khởi động chạy",
        meta: "8 phút",
        steps: [
          { name: "Chạy nhẹ quanh sân", dose: "3 phút" },
          { name: "Vừa chạy vừa mở háng, khép háng", dose: "2 lượt mỗi kiểu" },
          { name: "Chạy ngang, chạy lùi, đổi hướng", dose: "2 lượt mỗi kiểu" },
        ],
      },
      {
        kind: "exercises",
        title: "Kích hoạt cơ",
        meta: "6–8 phút",
        note: "Không dùng tạ.",
        items: [
          { exercise: "plank", target: { sets: 2, amount: 30, unit: "seconds" } },
          { exercise: "side-plank", target: { sets: 2, amount: 20, unit: "seconds", side: "bên" } },
          { exercise: "reverse-lunge", target: { sets: 1, amount: 8, side: "chân" } },
          { exercise: "lateral-squat", target: { sets: 1, amount: 6, side: "bên" } },
        ],
      },
      {
        kind: "steps",
        title: "Trước khi bóng lăn",
        meta: "3 phút",
        steps: [
          { name: "Chạy tăng tốc", dose: "3 × 20 m", detail: "Khoảng 70%, 80% rồi 90% sức." },
          { name: "Bật nhảy, tiếp đất êm", dose: "6 lần" },
          { name: "Chuyền và sút nhẹ", dose: "1–2 phút" },
        ],
      },
      {
        kind: "steps",
        title: "Sau trận",
        meta: "10 phút",
        steps: [
          { name: "Đi bộ hạ nhịp tim", dose: "5 phút" },
          { name: "Giãn háng, đùi sau, bắp chân", dose: "45 giây mỗi bên" },
          { name: "Uống nước và ăn bữa có đạm, tinh bột", dose: "trong 1–2 giờ" },
        ],
      },
    ],
  },

  match_sim: {
    tone: "intense",
    load: 3,
    minutes: [40, 50],
    effort: "nặng",
    blocks: [
      {
        kind: "exercises",
        title: "Bổ trợ sau khi chạy",
        note: "Chỉ làm khi chân còn khỏe.",
        items: [
          { exercise: "standing-calf-raise", target: { sets: 2, amount: 15 }, rest: 45 },
          { exercise: "side-plank", target: { sets: 2, amount: 30, unit: "seconds", side: "bên" }, rest: 45 },
        ],
      },
      {
        kind: "steps",
        title: "Giãn cơ",
        meta: "3 phút",
        steps: [{ name: "Bắp chân, đùi sau", dose: "45 giây mỗi bên" }],
      },
    ],
  },

  zone2: {
    tone: "easy",
    load: 1,
    minutes: [40, 55],
    effort: "nhẹ, vẫn nói chuyện được",
    blocks: [
      {
        kind: "steps",
        title: "Zone 2, chọn một",
        meta: "30–45 phút",
        steps: [
          { name: "Đạp xe", dose: "30–45 phút", detail: "Nhẹ khớp nhất, hợp với hôm sau trận." },
          { name: "Chạy chậm", dose: "30–40 phút", detail: "Thở hụt hơi thì chuyển sang đi bộ." },
          { name: "Đi bộ dốc trên máy", dose: "30–45 phút", detail: "Độ dốc 6–10%, không vịn tay." },
        ],
      },
      {
        kind: "exercises",
        title: "Bụng và lưng nhẹ",
        meta: "8 phút",
        note: "Hai vòng, nghỉ 30 giây giữa các bài.",
        items: [
          { exercise: "side-plank", target: { sets: 1, amount: [20, 30], unit: "seconds", side: "bên" } },
          { exercise: "bicycle-crunch", target: { sets: 1, amount: 10, side: "bên" } },
          { exercise: "back-extension", target: { sets: 1, amount: 10 }, note: "không tạ" },
        ],
      },
      {
        kind: "steps",
        title: "Giãn cơ",
        meta: "8–10 phút",
        steps: [
          { name: "Gập hông (quỳ một gối)", dose: "60 giây mỗi bên" },
          { name: "Háng (ngồi chụm hai bàn chân)", dose: "60 giây" },
          { name: "Đùi sau", dose: "60 giây mỗi bên" },
          { name: "Bắp chân và cổ chân", dose: "60 giây mỗi bên" },
          { name: "Xoay lưng trên khi nằm nghiêng", dose: "8 lần mỗi bên" },
        ],
      },
    ],
  },

  rest: {
    tone: "rest",
    load: 0,
    minutes: null,
    effort: "Không tập",
    blocks: [
      {
        kind: "steps",
        title: "Nếu muốn vận động",
        steps: [
          { name: "Đi bộ", dose: "20–30 phút" },
          { name: "Giãn háng, hông, bắp chân", dose: "10 phút" },
        ],
      },
      {
        kind: "steps",
        title: "Để hồi phục tốt",
        steps: [
          { name: "Ngủ", dose: "7–9 giờ" },
          { name: "Ăn đủ đạm trong các bữa", dose: "cả ngày" },
          { name: "Uống đủ nước", dose: "cả ngày" },
        ],
      },
    ],
  },
};

export function toRange(value: number | Range): Range {
  return typeof value === "number" ? [value, value] : value;
}

function formatRange(value: number | Range): string {
  const [low, high] = toRange(value);
  return low === high ? String(low) : `${low}–${high}`;
}

/** "3 × 6–8", "2–3 × 20–30 giây mỗi bên" or, for a single set, "8 lần mỗi chân". */
export function formatTarget({ sets, amount, unit, side }: Target): string {
  const single = sets === 1;
  return [
    single ? null : `${formatRange(sets)} ×`,
    formatRange(amount),
    unit === "seconds" ? "giây" : single ? "lần" : null,
    side ? `mỗi ${side}` : null,
  ]
    .filter((part) => part !== null)
    .join(" ");
}

/** "60–90 giây" or "2–3 phút" */
export function formatRest(rest: number | Range): string {
  const [low, high] = toRange(rest);
  const inMinutes = low >= 120 && low % 60 === 0 && high % 60 === 0;
  return inMinutes ? `${formatRange([low / 60, high / 60])} phút` : `${formatRange([low, high])} giây`;
}

/** "55–65 phút" */
export function formatMinutes(range: Range): string {
  return `${range[0]}–${range[1]} phút`;
}

function mapRange(value: number | Range, change: (value: number) => number): number | Range {
  return typeof value === "number" ? change(value) : [change(value[0]), change(value[1])];
}

/** The target for an alternative. One of another kind (reps for a hold) cannot share it, so it gets a plain one. */
export function targetFor(exercise: ExerciseId, target: Target): Target {
  const timed = target.unit === "seconds";
  if (timed === (LOADS[exercise].kind === "hold")) return target;
  return timed ? { sets: target.sets, amount: [10, 12] } : { sets: target.sets, amount: [20, 30], unit: "seconds" };
}

/** Puts this cycle's exercise first. The one it replaces stays available. */
function rotate(item: Prescription, cycle: Cycle): Prescription {
  const turns = [item.exercise, ...(item.rotation ?? [])];
  const exercise = turns[(cycle.number - 1) % turns.length];
  if (exercise === item.exercise) return item;
  const others = item.alternatives?.filter((alternative) => alternative.exercise !== exercise) ?? [];
  return { ...item, exercise, target: targetFor(exercise, item.target), alternatives: [{ exercise: item.exercise, when: "Bài của chu kỳ trước." }, ...others] };
}

/** A prescription as it is trained in one week of a cycle. */
function prescribe(item: Prescription, cycle: Cycle): Prescription {
  const { exercise, target, rest, ...others } = rotate(item, cycle);
  const stage = item.main ? stageOf(cycle) : null;
  const sets = stage ? mapRange(target.sets, (value) => value + stage.sets) : target.sets;
  return {
    ...others,
    exercise,
    target: {
      ...target,
      sets: cycle.light ? mapRange(sets, (value) => Math.ceil(value / 2)) : sets,
      amount: stage ? mapRange(target.amount, (value) => value + stage.reps) : target.amount,
    },
    rest: stage && rest !== undefined ? mapRange(rest, (value) => value + stage.rest) : rest,
  };
}

/** Durations of a light week, where they differ. */
const LIGHT_MINUTES: Partial<Record<Session, Range>> = { strength_a: [30, 40], strength_b: [30, 40], match_sim: [20, 25] };
/** Minutes the extra sets of a cycle add. */
const MINUTES_PER_SET = 10;

/** A session's guide in one week of a cycle. */
export function guideFor(session: Session, cycle: Cycle): SessionGuide {
  const guide = GUIDES[session];
  const minutes = (cycle.light && LIGHT_MINUTES[session]) || guide.minutes;
  if (!isStrength(session)) return { ...guide, minutes };

  const longer = cycle.light ? 0 : stageOf(cycle).sets * MINUTES_PER_SET;
  return {
    ...guide,
    minutes: minutes && [minutes[0] + longer, minutes[1] + longer],
    effort: cycle.light ? "nhẹ, dừng khi còn 4 lần" : guide.effort,
    blocks: guide.blocks.flatMap((block): Block[] => {
      if (block.kind !== "exercises") return [block];
      if (block.title === MAIN_BLOCK) return [{ ...block, items: block.items.map((item) => prescribe(item, cycle)) }];
      return cycle.light ? [] : [block];
    }),
  };
}

/** The exercises of the main part with their targets, as written or as trained in a cycle. Empty for sessions without one. */
export function mainPrescriptions(session: Session, cycle?: Cycle): readonly Prescription[] {
  const { blocks } = cycle ? guideFor(session, cycle) : GUIDES[session];
  const main = blocks.find((block) => block.kind === "exercises" && block.title === MAIN_BLOCK);
  return main?.kind === "exercises" ? main.items : [];
}

export function mainExercises(session: Session, cycle: Cycle): ExerciseId[] {
  return mainPrescriptions(session, cycle).map((item) => item.exercise);
}

export type WeekSummary = { sessions: number; done: number; minutes: number; byTone: Record<Exclude<Tone, "rest">, number> };

/** Totals for the week overview. Rest days count for nothing. */
export function summarizeWeek(days: readonly { session: Session; done: boolean }[], cycle: Cycle): WeekSummary {
  const summary: WeekSummary = { sessions: 0, done: 0, minutes: 0, byTone: { strength: 0, intense: 0, easy: 0 } };
  for (const { session, done } of days) {
    const { tone, minutes } = guideFor(session, cycle);
    if (tone === "rest") continue;
    summary.sessions += 1;
    summary.byTone[tone] += 1;
    if (done) summary.done += 1;
    if (minutes) summary.minutes += (minutes[0] + minutes[1]) / 2;
  }
  return summary;
}
