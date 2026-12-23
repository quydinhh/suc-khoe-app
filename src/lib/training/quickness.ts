import type { Session } from "@/lib/plan/sessions";
import type { Cycle } from "./cycle";
import type { Step } from "./guides";

type StrengthSession = Extract<Session, "strength_a" | "strength_b">;

/**
 * Jumps and turns before the lifts, while the legs are fresh. Two sessions a
 * week of about 100 landings each made adult players turn faster in eight
 * weeks (Moran et al. 2024, a small study without a control group). Those were
 * trained players, so this starts lower and builds up with the cycle. `reps`
 * is per round; a round holds about twice as many landings.
 */
const DOSES = [
  { rounds: 3, reps: 6 },
  { rounds: 3, reps: 8 },
  { rounds: 4, reps: 8 },
  { rounds: 4, reps: 10 },
] as const;
const LIGHT_DOSE = { rounds: 2, reps: 6 } as const;

const DRILLS: Record<StrengthSession, (reps: number) => readonly Step[]> = {
  strength_a: (reps) => [
    { name: "Bật cao tại chỗ", dose: `${reps} lần`, detail: "Tiếp đất êm bằng cả bàn chân, gối không chụm vào." },
    { name: "Bật ngang qua lại", dose: `${reps / 2} lần mỗi bên`, detail: "Đứng vững rồi mới bật tiếp." },
    { name: "Bước ngang nhanh, đổi hướng", dose: "10 giây", detail: "Hạ thấp hông, chạm vạch cách nhau 3 m." },
  ],
  strength_b: (reps) => [
    { name: "Bật xa tại chỗ", dose: `${reps} lần`, detail: "Giữ yên 2 giây sau mỗi lần tiếp đất." },
    { name: "Nhảy ngang một chân", dose: `${reps / 2} lần mỗi chân`, detail: "Tiếp đất bằng chân kia, giữ thăng bằng 2 giây." },
    { name: "Chạy 5 m, quay đầu chạy về", dose: "2 lượt", detail: "Đổi chân trụ mỗi lượt. Không có chỗ thì chạy nhanh tại chỗ 10 giây." },
  ],
};

export function quicknessBlock(session: StrengthSession, { week, light }: Pick<Cycle, "week" | "light">) {
  const { rounds, reps } = light ? LIGHT_DOSE : DOSES[week - 1];
  return {
    kind: "steps",
    title: "Nhanh nhạy",
    meta: `${rounds} vòng, ${light ? "5" : "8–10"} phút`,
    note: "Nghỉ 60–90 giây giữa các vòng. Bỏ qua nếu gối hoặc cổ chân đau.",
    steps: DRILLS[session](reps),
  } as const;
}
