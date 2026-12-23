import type { Session } from "@/lib/plan/sessions";
import type { ExerciseId } from "./exercises";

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
  /** Why the exercise is in this session. */
  why?: string;
  alternatives?: readonly Alternative[];
};

/** One stretch of an interval run. Effort is RPE on a 1–10 scale. */
export type Interval = { name: string; seconds: number; effort: number };

export type Block =
  | { kind: "steps"; title: string; meta?: string; note?: string; steps: readonly Step[] }
  | { kind: "exercises"; title: string; meta?: string; note?: string; items: readonly Prescription[] }
  | { kind: "intervals"; title: string; meta?: string; note?: string; rounds: number; intervals: readonly Interval[] };

export type Source = { text: string; url: string };

export type SessionGuide = {
  tone: Tone;
  /** 0 for rest to 3 for a match: the bar height in the week overview. */
  load: 0 | 1 | 2 | 3;
  /** Shortest and longest usual duration in minutes, or null when there is nothing to time. */
  minutes: readonly [number, number] | null;
  effort: string;
  goal: string;
  focus: readonly string[];
  blocks: readonly Block[];
  sources?: readonly Source[];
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
    effort: "RPE 7–8",
    goal: "Sức mạnh toàn thân với các bài tạ đòn chính. Mỗi hiệp dừng khi còn dư 2–3 lần, không tập đến thất bại.",
    focus: ["Đùi trước", "Đùi sau", "Ngực", "Xô"],
    blocks: [
      GYM_WARM_UP,
      {
        kind: "exercises",
        title: MAIN_BLOCK,
        items: [
          {
            exercise: "back-squat",
            target: { sets: 3, amount: [6, 8] },
            rest: [120, 180],
            alternatives: [
              { exercise: "front-squat", when: "Muốn thân đứng thẳng hơn, dùng tạ nhẹ hơn." },
              { exercise: "leg-press", when: "Hết giá squat hoặc lưng đang mỏi." },
            ],
          },
          {
            exercise: "bench-press",
            target: { sets: 3, amount: [6, 8] },
            rest: 120,
            alternatives: [
              { exercise: "dumbbell-bench-press", when: "Không có người đỡ tạ." },
              { exercise: "push-up", when: "Tập ở nhà." },
            ],
          },
          {
            exercise: "romanian-deadlift",
            target: { sets: 3, amount: 8 },
            rest: 120,
            alternatives: [
              { exercise: "dumbbell-romanian-deadlift", when: "Muốn nhẹ hơn cho lưng dưới." },
              { exercise: "back-extension", when: "Không còn thanh đòn trống." },
            ],
          },
          {
            exercise: "lat-pulldown",
            target: { sets: 3, amount: [8, 10] },
            rest: [60, 90],
            alternatives: [
              { exercise: "pull-up", when: "Kéo được từ 6 cái trở lên." },
              { exercise: "close-grip-pulldown", when: "Vai khó chịu khi cầm rộng." },
            ],
          },
          {
            exercise: "dumbbell-curl",
            target: { sets: 2, amount: [10, 12] },
            rest: 60,
            alternatives: [{ exercise: "barbell-curl", when: "Hết tạ tay vừa sức." }],
          },
          {
            exercise: "triceps-pushdown",
            target: { sets: 2, amount: [10, 12] },
            rest: 60,
            alternatives: [{ exercise: "rope-pushdown", when: "Cổ tay khó chịu với thanh thẳng." }],
          },
          {
            exercise: "plank",
            target: { sets: 3, amount: [45, 60], unit: "seconds" },
            rest: 45,
            alternatives: [{ exercise: "ab-rollout", when: "Giữ 60 giây đã thấy dễ." }],
          },
        ],
      },
      {
        kind: "exercises",
        title: "Bổ trợ cho sân 5",
        note: "Chọn một bài khi còn sức. Bỏ qua nếu hôm sau có trận.",
        items: [
          {
            exercise: "lying-leg-curl",
            target: { sets: 2, amount: [10, 12] },
            rest: 60,
            why: "Đùi sau chịu tải lớn khi bứt tốc. Có người giữ chân thì thay bằng Nordic curl 2 × 5, hạ người thật chậm.",
          },
          {
            exercise: "side-plank",
            target: { sets: 2, amount: 30, unit: "seconds", side: "bên" },
            rest: 45,
            why: "Giữ thân vững khi tì đè và đổi hướng.",
          },
          {
            exercise: "lateral-squat",
            target: { sets: 2, amount: 8, side: "bên" },
            rest: 60,
            why: "Tập đẩy ngang, hướng mà squat và chạy thẳng không có.",
          },
        ],
      },
      GYM_COOL_DOWN,
    ],
    sources: [
      {
        text: "Phân tích gộp 15 nghiên cứu (8.459 người): chương trình có Nordic curl giảm khoảng một nửa số chấn thương đùi sau.",
        url: "https://search.pedro.org.au/search-results/record-detail/56553",
      },
      {
        text: "Hướng dẫn tập kháng lực của ACSM: khi làm dư được 1–2 lần so với mục tiêu thì tăng tạ 2–10%. App tính mức tạ đề xuất theo mốc này.",
        url: "https://pubmed.ncbi.nlm.nih.gov/19204579/",
      },
    ],
  },

  strength_b: {
    tone: "strength",
    load: 2,
    minutes: [55, 65],
    effort: "RPE 7–8",
    goal: "Sức mạnh một chân, mông và háng, sát với chạy và đổi hướng trên sân. Dừng khi còn dư 2–3 lần.",
    focus: ["Mông", "Háng", "Vai", "Lưng giữa"],
    blocks: [
      GYM_WARM_UP,
      {
        kind: "exercises",
        title: MAIN_BLOCK,
        items: [
          {
            exercise: "bulgarian-split-squat",
            target: { sets: 3, amount: 8, side: "chân" },
            rest: [90, 120],
            alternatives: [
              { exercise: "reverse-lunge", when: "Khó giữ thăng bằng." },
              { exercise: "step-up", when: "Gối khó chịu khi xuống sâu." },
            ],
          },
          {
            exercise: "hip-thrust",
            target: { sets: 3, amount: [8, 10] },
            rest: 90,
            alternatives: [{ exercise: "back-extension", when: "Không có ghế hoặc đệm lót thanh." }],
          },
          {
            exercise: "dumbbell-shoulder-press",
            target: { sets: 3, amount: [8, 10] },
            rest: [60, 90],
            alternatives: [{ exercise: "one-arm-shoulder-press", when: "Hết ghế tựa." }],
          },
          {
            exercise: "seated-cable-row",
            target: { sets: 3, amount: 10 },
            rest: [60, 90],
            alternatives: [{ exercise: "t-bar-row", when: "Máy cáp đang có người dùng." }],
          },
          {
            exercise: "hammer-curl",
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
            why: "Bài đáng giữ nhất cho người đá banh vì tập thẳng vào cơ khép háng.",
            alternatives: [
              { exercise: "adductor-machine", when: "Mới tập hoặc háng đang mỏi." },
              { exercise: "cable-adduction", when: "Muốn tập háng ở tư thế đứng." },
            ],
          },
          {
            exercise: "standing-calf-raise",
            target: { sets: 3, amount: [15, 20] },
            rest: 60,
            alternatives: [{ exercise: "seated-calf-raise", when: "Muốn tập phần bắp chân sâu." }],
          },
        ],
      },
      {
        kind: "exercises",
        title: "Bổ trợ cho sân 5",
        note: "Chọn một bài khi còn sức. Bỏ qua nếu hôm sau có trận.",
        items: [
          {
            exercise: "step-up",
            target: { sets: 2, amount: 8, side: "chân" },
            rest: 60,
            why: "Lực đạp một chân khi bứt tốc từ đứng yên.",
          },
          {
            exercise: "ab-rollout",
            target: { sets: 2, amount: 8 },
            rest: 60,
            why: "Giữ thân không gập khi sút và tranh chấp.",
          },
          {
            exercise: "back-extension",
            target: { sets: 2, amount: 12 },
            rest: 60,
            why: "Lưng dưới và đùi sau bền hơn ở cuối trận.",
          },
        ],
      },
      GYM_COOL_DOWN,
    ],
    sources: [
      {
        text: "Thử nghiệm trên 35 đội bóng Na Uy: nhóm tập bài khép háng Copenhagen có nguy cơ gặp vấn đề ở háng thấp hơn 41%.",
        url: "https://research.regionh.dk/en/publications/the-adductor-strengthening-programme-prevents-groin-problems-amon/",
      },
      {
        text: "Hướng dẫn tập kháng lực của ACSM: khi làm dư được 1–2 lần so với mục tiêu thì tăng tạ 2–10%. App tính mức tạ đề xuất theo mốc này.",
        url: "https://pubmed.ncbi.nlm.nih.gov/19204579/",
      },
    ],
  },

  football: {
    tone: "intense",
    load: 3,
    minutes: [75, 90],
    effort: "RPE 8–9",
    goal: "Trận sân 5 là buổi nặng nhất tuần. Khởi động đủ để vào trận không bị cứng và ít chấn thương hơn.",
    focus: ["Bứt tốc", "Đổi hướng", "Sức bền"],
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
        note: "Tập ngay trên sân, không dùng tạ dù hình vẽ có tạ.",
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
    sources: [
      {
        text: "Thử nghiệm trên 71 người chơi futsal nghiệp dư: nhóm khởi động theo FIFA 11+ có 6,5 chấn thương mỗi 1.000 giờ, nhóm còn lại 11,6.",
        url: "https://www.bisp-surf.de/Record/PU202010009266",
      },
    ],
  },

  match_sim: {
    tone: "intense",
    load: 3,
    minutes: [40, 45],
    effort: "RPE 8 ở đoạn nhanh",
    goal: "Thay cho trận đấu: chạy nhanh ngắn, hồi chưa hết rồi chạy tiếp, giống nhịp sân 5.",
    focus: ["Sức bền tốc độ", "Hồi phục nhanh"],
    blocks: [
      {
        kind: "steps",
        title: "Khởi động",
        meta: "8 phút",
        steps: [
          { name: "Đi bộ nhanh rồi chạy nhẹ", dose: "6 phút", detail: "Đặt máy ở độ dốc 1%." },
          { name: "Chạy tăng tốc", dose: "3 × 15 giây", detail: "Nghỉ 30 giây giữa các lần." },
        ],
      },
      {
        kind: "intervals",
        title: "Hai hiệp đấu",
        meta: "2 × 12 phút",
        note: "Mỗi hiệp chạy 6 vòng, nghỉ 3 phút giữa hai hiệp. Máy tăng tốc chậm thì nâng độ dốc lên 4–6% ở đoạn nhanh.",
        rounds: 6,
        intervals: [
          { name: "Nhanh", seconds: 30, effort: 8 },
          { name: "Vừa", seconds: 45, effort: 6 },
          { name: "Đi bộ", seconds: 45, effort: 3 },
        ],
      },
      {
        kind: "intervals",
        title: "Bài đổi: 4 × 4 phút",
        meta: "25 phút",
        note: "Dùng xen kẽ với hai hiệp đấu ở trên, mỗi buổi chỉ chọn một bài. Từ phút thứ hai của mỗi quãng, nhịp tim nên ở 90–95% mức cao nhất.",
        rounds: 4,
        intervals: [
          { name: "Nhanh", seconds: 240, effort: 9 },
          { name: "Chạy chậm", seconds: 180, effort: 4 },
        ],
      },
      {
        kind: "steps",
        title: "Tăng dần",
        steps: [
          { name: "Hoàn thành đủ và còn sức", dose: "tuần sau thêm 1 vòng mỗi hiệp" },
          { name: "Đoạn nhanh cuối bị hụt", dose: "giữ nguyên hoặc giảm tốc độ một nấc" },
        ],
      },
      {
        kind: "exercises",
        title: "Bổ trợ sau khi chạy",
        note: "Chỉ làm khi chân còn khỏe.",
        items: [
          { exercise: "standing-calf-raise", target: { sets: 2, amount: 15 }, rest: 45, why: "Bắp chân chịu tải lớn khi chạy biến tốc." },
          { exercise: "side-plank", target: { sets: 2, amount: 30, unit: "seconds", side: "bên" }, rest: 45, why: "Giữ thân vững khi chân đã mỏi." },
        ],
      },
      {
        kind: "steps",
        title: "Thả lỏng",
        meta: "5 phút",
        steps: [
          { name: "Đi bộ", dose: "3 phút" },
          { name: "Giãn bắp chân, đùi sau", dose: "45 giây mỗi bên" },
        ],
      },
    ],
    sources: [
      {
        text: "Thử nghiệm trên 19 cầu thủ trẻ: tập thêm bài 4 × 4 phút hai lần mỗi tuần trong 8 tuần, quãng đường chạy trong trận tăng 20% và số lần chạy nước rút tăng gấp đôi.",
        url: "https://pubmed.ncbi.nlm.nih.gov/11689745/",
      },
    ],
  },

  zone2: {
    tone: "easy",
    load: 1,
    minutes: [40, 55],
    effort: "RPE 3–4",
    goal: "Xây nền sức bền mà không làm mệt thêm. Nói được cả câu dài là đúng mức.",
    focus: ["Sức bền nền", "Hồi phục", "Độ linh hoạt"],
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
    goal: "Cơ thể khỏe lên trong lúc nghỉ. Ngày này không cần bù buổi nào.",
    focus: ["Ngủ", "Ăn đủ", "Đi lại nhẹ"],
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

/** The exercises of the main part with their targets. Empty for sessions without one. */
export function mainPrescriptions(session: Session): readonly Prescription[] {
  const main = GUIDES[session].blocks.find((block) => block.kind === "exercises" && block.title === MAIN_BLOCK);
  return main?.kind === "exercises" ? main.items : [];
}

export function mainExercises(session: Session): ExerciseId[] {
  return mainPrescriptions(session).map((item) => item.exercise);
}

export type WeekSummary = { sessions: number; done: number; minutes: number; byTone: Record<Exclude<Tone, "rest">, number> };

/** Totals for the week overview. Rest days count for nothing. */
export function summarizeWeek(days: readonly { session: Session; done: boolean }[]): WeekSummary {
  const summary: WeekSummary = { sessions: 0, done: 0, minutes: 0, byTone: { strength: 0, intense: 0, easy: 0 } };
  for (const { session, done } of days) {
    const { tone, minutes } = GUIDES[session];
    if (tone === "rest") continue;
    summary.sessions += 1;
    summary.byTone[tone] += 1;
    if (done) summary.done += 1;
    if (minutes) summary.minutes += (minutes[0] + minutes[1]) / 2;
  }
  return summary;
}
