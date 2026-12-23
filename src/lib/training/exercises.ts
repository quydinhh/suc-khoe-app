/** Library sections, in the order the library shows them. */
export const EXERCISE_GROUPS = ["legs", "push", "pull", "core", "calf"] as const;
export type ExerciseGroup = (typeof EXERCISE_GROUPS)[number];

export const EXERCISE_GROUP_LABEL: Record<ExerciseGroup, string> = {
  legs: "Đùi và mông",
  push: "Ngực, vai, tay sau",
  pull: "Lưng và tay trước",
  core: "Bụng và háng",
  calf: "Bắp chân",
};

export type Exercise = {
  name: string;
  /** What the movement is, for someone who does not know the English name. */
  summary: string;
  group: ExerciseGroup;
  muscles: readonly string[];
  /** Drawings in public/exercises: `<id>-1.svg` is the start, `<id>-2.svg` the end. */
  frames: 1 | 2;
  cues: readonly string[];
  /** Where the drawing differs from how the exercise is prescribed here. */
  artNote?: string;
};

const LIBRARY = {
  "back-squat": {
    name: "Barbell Back Squat",
    summary: "Gánh tạ đòn sau vai, ngồi xuống rồi đứng lên",
    group: "legs",
    muscles: ["Đùi trước", "Mông", "Thân người"],
    frames: 2,
    cues: [
      "Chân rộng bằng vai, hít sâu và siết bụng trước khi xuống.",
      "Hạ hông xuống và hơi ra sau, gối đi cùng hướng mũi chân.",
      "Đẩy sàn để đứng lên, lưng giữ nguyên độ cong tự nhiên.",
    ],
  },
  "front-squat": {
    name: "Front Squat",
    summary: "Squat với tạ đòn đặt trước vai",
    group: "legs",
    muscles: ["Đùi trước", "Mông", "Bụng"],
    frames: 2,
    cues: ["Khuỷu nâng cao để thanh nằm trên vai.", "Thân đứng thẳng hơn back squat.", "Dùng tạ nhẹ hơn back squat."],
  },
  "leg-press": {
    name: "Leg Press",
    summary: "Đạp đùi trên máy",
    group: "legs",
    muscles: ["Đùi trước", "Mông"],
    frames: 2,
    cues: ["Lưng dưới luôn áp vào đệm.", "Hạ tới khi đùi gần bụng mà hông chưa nhấc.", "Không khóa cứng gối ở trên."],
  },
  "romanian-deadlift": {
    name: "Romanian Deadlift",
    summary: "Gập hông với tạ đòn, gối gần như giữ nguyên",
    group: "legs",
    muscles: ["Đùi sau", "Mông", "Lưng dưới"],
    frames: 2,
    cues: [
      "Gối hơi chùng, đẩy hông ra sau.",
      "Thanh đi sát chân, dừng khi thấy căng đùi sau.",
      "Siết mông để đứng lên, không ngửa lưng ở trên.",
    ],
  },
  "dumbbell-romanian-deadlift": {
    name: "Dumbbell Romanian Deadlift",
    summary: "Gập hông với hai tạ tay",
    group: "legs",
    muscles: ["Đùi sau", "Mông"],
    frames: 2,
    cues: ["Hai tạ đi sát đùi.", "Đẩy hông ra sau, lưng phẳng.", "Dễ kiểm soát hơn tạ đòn khi lưng dưới đang mỏi."],
  },
  "lying-leg-curl": {
    name: "Lying Leg Curl",
    summary: "Nằm sấp móc đùi sau trên máy",
    group: "legs",
    muscles: ["Đùi sau"],
    frames: 2,
    cues: ["Hông áp xuống đệm.", "Kéo gót về mông trong 1 giây.", "Hạ chậm 3 giây."],
  },
  "bulgarian-split-squat": {
    name: "Bulgarian Split Squat",
    summary: "Squat một chân, chân sau gác lên ghế",
    group: "legs",
    muscles: ["Đùi trước", "Mông", "Giữ thăng bằng"],
    frames: 2,
    cues: [
      "Chân sau đặt trên ghế, chân trước chịu lực chính.",
      "Hạ thẳng xuống, gối theo hướng mũi chân.",
      "Đẩy qua cả bàn chân trước. Không cần tạ quá nặng.",
    ],
    artNote: "Hình vẽ dùng tạ đòn. Cầm hai tạ tay dọc thân dễ giữ thăng bằng hơn.",
  },
  "reverse-lunge": {
    name: "Reverse Lunge",
    summary: "Bước lùi, hạ gối sau",
    group: "legs",
    muscles: ["Mông", "Đùi trước"],
    frames: 2,
    cues: ["Bước lùi vừa đủ để hai gối gần vuông góc.", "Dồn lực vào chân trước.", "Đẩy sàn để về tư thế đứng."],
  },
  "step-up": {
    name: "Step-up",
    summary: "Bước lên bục bằng một chân",
    group: "legs",
    muscles: ["Mông", "Đùi trước"],
    frames: 2,
    cues: ["Đặt cả bàn chân lên bục.", "Đứng lên bằng chân trên bục, chân dưới không bật.", "Hạ xuống chậm."],
  },
  "lateral-squat": {
    name: "Lateral Squat",
    summary: "Đứng rộng chân, hạ hông sang từng bên",
    group: "legs",
    muscles: ["Háng", "Mông", "Đùi trước"],
    frames: 2,
    cues: ["Chân đứng rộng, hai bàn chân hướng trước.", "Hạ hông sang một bên, chân kia duỗi thẳng.", "Bắt đầu không tạ rồi mới thêm."],
    artNote: "Hình vẽ dùng tạ đòn. Nên tập không tạ hoặc ôm một tạ tay trước ngực.",
  },
  "hip-thrust": {
    name: "Hip Thrust",
    summary: "Vai tựa ghế, đẩy hông lên với tạ đòn",
    group: "legs",
    muscles: ["Mông", "Đùi sau"],
    frames: 1,
    cues: [
      "Vai tựa ghế, thanh đặt trên hông và có đệm lót.",
      "Đẩy hông lên tới khi thân và đùi thẳng hàng.",
      "Siết mông 1–2 giây ở trên, không ưỡn lưng.",
    ],
  },
  "back-extension": {
    name: "Back Extension",
    summary: "Gập và duỗi hông trên ghế lưng",
    group: "legs",
    muscles: ["Lưng dưới", "Mông", "Đùi sau"],
    frames: 2,
    cues: ["Gập từ hông, lưng phẳng.", "Siết mông để đưa thân lên.", "Dừng khi thân thẳng hàng với chân."],
  },
  "bench-press": {
    name: "Barbell Bench Press",
    summary: "Nằm ghế đẩy tạ đòn",
    group: "push",
    muscles: ["Ngực", "Vai trước", "Tay sau"],
    frames: 2,
    cues: ["Vai và mông giữ trên ghế, chân đạp chắc xuống sàn.", "Hạ thanh về giữa ngực.", "Đẩy lên có kiểm soát."],
  },
  "dumbbell-bench-press": {
    name: "Dumbbell Bench Press",
    summary: "Nằm ghế đẩy hai tạ tay",
    group: "push",
    muscles: ["Ngực", "Vai trước", "Tay sau"],
    frames: 2,
    cues: ["Hạ tạ ngang giữa ngực.", "Khuỷu chếch khoảng 45 độ so với thân.", "Tập được khi không có người đỡ tạ."],
  },
  "push-up": {
    name: "Push-up",
    summary: "Hít đất",
    group: "push",
    muscles: ["Ngực", "Tay sau", "Bụng"],
    frames: 2,
    cues: ["Thân thẳng từ đầu tới gót.", "Hạ ngực gần chạm sàn.", "Dễ quá thì gác chân lên ghế."],
  },
  "dumbbell-shoulder-press": {
    name: "Dumbbell Shoulder Press",
    summary: "Ngồi tựa ghế, đẩy hai tạ tay qua đầu",
    group: "push",
    muscles: ["Vai", "Tay sau"],
    frames: 2,
    cues: ["Lưng tựa ghế, siết bụng.", "Đẩy tạ lên qua đầu.", "Hạ có kiểm soát, không ưỡn lưng dưới."],
  },
  "one-arm-shoulder-press": {
    name: "One-arm Shoulder Press",
    summary: "Đứng đẩy một tạ tay qua đầu",
    group: "push",
    muscles: ["Vai", "Tay sau", "Bụng"],
    frames: 2,
    cues: ["Siết bụng và mông để thân không nghiêng.", "Đẩy thẳng lên.", "Bắt đầu bằng tay yếu hơn."],
  },
  "triceps-pushdown": {
    name: "Cable Triceps Pushdown",
    summary: "Đứng kéo cáp xuống để duỗi khuỷu",
    group: "push",
    muscles: ["Tay sau"],
    frames: 2,
    cues: ["Khuỷu cố định sát thân.", "Chỉ duỗi cẳng tay.", "Siết ở cuối rồi thả lên chậm."],
  },
  "rope-pushdown": {
    name: "Rope Pushdown",
    summary: "Kéo cáp xuống bằng dây thừng",
    group: "push",
    muscles: ["Tay sau"],
    frames: 2,
    cues: ["Tách hai đầu dây ở cuối động tác.", "Khuỷu không đưa ra trước."],
  },
  "overhead-cable-triceps": {
    name: "Overhead Cable Triceps Extension",
    summary: "Duỗi khuỷu qua đầu với dây cáp",
    group: "push",
    muscles: ["Tay sau"],
    frames: 2,
    cues: ["Khuỷu hướng ra trước, cánh tay trên giữ yên.", "Duỗi hết khuỷu.", "Hạ chậm về sau đầu."],
  },
  "lat-pulldown": {
    name: "Lat Pulldown",
    summary: "Ngồi kéo xô xuống trước ngực",
    group: "pull",
    muscles: ["Xô", "Lưng giữa", "Tay trước"],
    frames: 2,
    cues: ["Ngực mở, kéo khuỷu xuống.", "Đưa thanh về phần trên của ngực.", "Không giật, không ngả người lấy đà."],
  },
  "close-grip-pulldown": {
    name: "Close-grip Pulldown",
    summary: "Kéo xô với tay cầm hẹp",
    group: "pull",
    muscles: ["Xô", "Tay trước"],
    frames: 2,
    cues: ["Kéo tay cầm về trên ngực.", "Khuỷu đi sát thân."],
  },
  "pull-up": {
    name: "Pull-up",
    summary: "Kéo xà",
    group: "pull",
    muscles: ["Xô", "Tay trước", "Bụng"],
    frames: 2,
    cues: ["Bắt đầu từ tư thế treo, vai hạ xuống.", "Kéo tới khi cằm qua xà.", "Chưa đủ sức thì dùng dây trợ lực."],
  },
  "seated-cable-row": {
    name: "Seated Cable Row",
    summary: "Ngồi kéo cáp về bụng",
    group: "pull",
    muscles: ["Lưng giữa", "Xô", "Tay trước"],
    frames: 2,
    cues: ["Lưng trung lập, kéo khuỷu ra sau.", "Siết hai bả vai ở cuối.", "Không ngả người lấy đà."],
  },
  "t-bar-row": {
    name: "T-bar Row",
    summary: "Gập người kéo tạ chữ T",
    group: "pull",
    muscles: ["Lưng giữa", "Xô"],
    frames: 2,
    cues: ["Giữ lưng phẳng suốt hiệp.", "Kéo tay cầm về bụng.", "Lưng dưới đang mỏi thì chọn máy có đệm ngực."],
  },
  "dumbbell-curl": {
    name: "Dumbbell Biceps Curl",
    summary: "Cuốn tạ tay",
    group: "pull",
    muscles: ["Tay trước"],
    frames: 2,
    cues: ["Khuỷu sát thân.", "Không đung đưa người.", "Hạ chậm 2–3 giây."],
  },
  "barbell-curl": {
    name: "Barbell Curl",
    summary: "Cuốn tạ đòn",
    group: "pull",
    muscles: ["Tay trước"],
    frames: 2,
    cues: ["Tay cầm rộng bằng vai.", "Thân đứng yên.", "Hạ chậm 2–3 giây."],
  },
  "hammer-curl": {
    name: "Hammer Curl",
    summary: "Cuốn tạ tay, lòng bàn tay hướng vào nhau",
    group: "pull",
    muscles: ["Tay trước", "Cẳng tay"],
    frames: 2,
    cues: ["Lòng bàn tay hướng vào nhau suốt động tác.", "Khuỷu sát thân.", "Hạ chậm."],
  },
  "rope-hammer-curl": {
    name: "Rope Hammer Curl",
    summary: "Cuốn cáp với dây thừng",
    group: "pull",
    muscles: ["Tay trước", "Cẳng tay"],
    frames: 2,
    cues: ["Khuỷu cố định.", "Lực căng của cáp giữ đều cả lên và xuống."],
  },
  plank: {
    name: "Plank",
    summary: "Chống khuỷu giữ thân thẳng",
    group: "core",
    muscles: ["Bụng", "Mông"],
    frames: 1,
    cues: ["Siết bụng và mông.", "Thân thẳng từ đầu tới gót, không võng lưng.", "Hụt form thì dừng, không cố thêm giây."],
  },
  "side-plank": {
    name: "Side Plank",
    summary: "Chống một khuỷu, giữ thân nghiêng",
    group: "core",
    muscles: ["Bụng bên", "Mông bên"],
    frames: 2,
    cues: ["Khuỷu ngay dưới vai.", "Nâng hông thành một đường thẳng.", "Khó quá thì chống gối dưới."],
  },
  "ab-rollout": {
    name: "Barbell Rollout",
    summary: "Quỳ gối, lăn tạ ra trước rồi kéo về",
    group: "core",
    muscles: ["Bụng", "Xô"],
    frames: 2,
    cues: ["Siết mông, không để lưng võng.", "Chỉ lăn xa tới mức còn giữ được bụng.", "Kéo về bằng bụng, không bằng tay."],
  },
  "bicycle-crunch": {
    name: "Bicycle Crunch",
    summary: "Nằm ngửa đạp xe, xoay thân",
    group: "core",
    muscles: ["Bụng", "Bụng bên"],
    frames: 2,
    cues: ["Lưng dưới áp sàn.", "Xoay vai về gối đối diện.", "Làm chậm, không giật cổ."],
  },
  "copenhagen-plank": {
    name: "Copenhagen Plank",
    summary: "Plank nghiêng, chân trên gác ghế",
    group: "core",
    muscles: ["Háng (cơ khép)", "Bụng bên"],
    frames: 1,
    cues: [
      "Một chân đặt trên ghế, khuỷu ngay dưới vai.",
      "Nâng hông để thân thẳng, không võng.",
      "Mới tập thì gác gối lên ghế thay vì gác bàn chân.",
    ],
  },
  "adductor-machine": {
    name: "Adductor Machine",
    summary: "Ngồi máy khép đùi",
    group: "core",
    muscles: ["Háng (cơ khép)"],
    frames: 2,
    cues: ["Khép chậm, giữ 1 giây.", "Mở ra có kiểm soát, không để tạ kéo bật."],
  },
  "cable-adduction": {
    name: "Cable Hip Adduction",
    summary: "Đứng kéo cáp khép một chân",
    group: "core",
    muscles: ["Háng (cơ khép)", "Giữ thăng bằng"],
    frames: 2,
    cues: ["Đứng vững trên chân trụ.", "Kéo chân qua trước chân trụ.", "Dùng tạ nhẹ."],
  },
  "standing-calf-raise": {
    name: "Standing Calf Raise",
    summary: "Đứng nhón gót",
    group: "calf",
    muscles: ["Bắp chân"],
    frames: 2,
    cues: ["Đứng vững, hạ gót có kiểm soát.", "Nhón cao, giữ 1 giây.", "Hạ 2–3 giây."],
  },
  "seated-calf-raise": {
    name: "Seated Calf Raise",
    summary: "Ngồi nhón gót",
    group: "calf",
    muscles: ["Bắp chân sâu"],
    frames: 2,
    cues: ["Hạ gót hết tầm.", "Nhón cao, giữ 1 giây."],
  },
} as const satisfies Record<string, Exercise>;

export type ExerciseId = keyof typeof LIBRARY;

export const EXERCISES: Record<ExerciseId, Exercise> = LIBRARY;
export const EXERCISE_IDS = Object.keys(LIBRARY) as ExerciseId[];

/** Path of one drawing, or null when the exercise has no second frame. */
export function exerciseImage(id: ExerciseId, frame: 1 | 2): string | null {
  return frame <= EXERCISES[id].frames ? `/exercises/${id}-${frame}.svg` : null;
}
