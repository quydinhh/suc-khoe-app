import { daysBetween } from "@/lib/dates";
import { toRange, type Target } from "./guides";
import { countsPerSide, loggedWeight, totalWeight, type Load } from "./loads";
import type { AdviceLevel } from "./readiness";

/** One finished set. `amount` is reps, or seconds for a hold; `at` is when it was ticked off. */
export type LoggedSet = { kg: number | null; amount: number; at: string | null; warmup?: true };

export const MAX_SETS = 20;

/** What was done of one exercise on one day. `rir` is how many more reps the last set had in it. */
export type SetLog = { day: string; sets: readonly LoggedSet[]; rir: number | null };

export type Suggestion = {
  kind: "first" | "increase" | "more" | "repeat" | "back_off" | "lighter";
  sets: number;
  /** Null when there is no weight to suggest: a first time, or an exercise without one. */
  kg: number | null;
  /** Reps or seconds to aim for in every set. */
  amount: number;
  reason: string;
};

/** After this long without an exercise its old weight is no longer a safe starting point. */
const LAYOFF_DAYS = 21;
/** A break from all lifting costs more. The steps are coaching practice, not measured optima. */
const BREAKS = [
  { days: 56, share: 0.6, reason: "Nghỉ tạ hơn 8 tuần: bắt đầu nhẹ, thấy dễ thì tăng dần trong buổi." },
  { days: 28, share: 0.8, reason: "Nghỉ tạ hơn 4 tuần nên bắt đầu nhẹ lại." },
] as const;
/** After a shorter one the weight stays where it was. */
const PAUSE_DAYS = 14;
/** Largest jump in weight, from the ACSM position stand's 2–10%. */
const MAX_JUMP = 0.1;
const BACK_OFF = 0.9;

/** Longer sets than this train endurance, not strength. */
const MOST_REPS = 30;
/** Reps to keep in hand when a weight is worked out for other reps than the logged ones. */
const RESERVE = 2;

/** The one-rep maximum as a multiple of the weight lifted `reps` times, by Epley's formula, and back. */
export const epley = (reps: number) => 1 + reps / 30;
const repsAt = (share: number) => (share - 1) * 30;

/** Logs without their warm-up sets, which say nothing about progress. */
export function mainSetsOnly<T extends { sets: readonly LoggedSet[] }>(logs: readonly T[]): T[] {
  return logs.map((log) => ({ ...log, sets: log.sets.filter((set) => !set.warmup) })).filter((log) => log.sets.length > 0);
}

/** The warm-up from the guide: the empty bar, then half and three quarters of the day's weight. */
export function warmupSets(kg: number | null, load: Load): { kg: number | null; amount: number }[] {
  if (load.kind !== "weight") return [];
  const emptyBar = load.perSide ? 0 : (load.bar ?? null);
  if (kg === null) return [{ kg: emptyBar, amount: 8 }];
  const steps = [
    { kg: roundDown(kg * 0.5, load.step), amount: 5 },
    { kg: roundDown(kg * 0.75, load.step), amount: 3 },
  ].filter((set, index, all) => set.kg < kg && set.kg > (emptyBar ?? 0) && set.kg !== all[index - 1]?.kg);
  return emptyBar !== null && emptyBar < kg ? [{ kg: emptyBar, amount: 8 }, ...steps] : steps;
}

/** Heaviest weight of the day; lighter sets before it are build-up. */
export function topWeight(sets: readonly LoggedSet[]): number | null {
  const weights = sets.flatMap((set) => set.kg ?? []);
  return weights.length > 0 ? Math.max(...weights) : null;
}

/** The sets that count: those at the heaviest weight. */
export function workingSets(sets: readonly LoggedSet[]): readonly LoggedSet[] {
  const top = topWeight(sets);
  return top === null ? sets : sets.filter((set) => set.kg === top);
}

function roundDown(kg: number, grain: number): number {
  return Math.max(grain, Math.floor(kg / grain + 1e-9) * grain);
}

function nextWeight(kg: number, load: Extract<Load, { kind: "weight" }>): number | null {
  const total = totalWeight(kg, load);
  const jump = [load.step, load.grain].find((step) => totalWeight(kg + step, load) - total <= total * MAX_JUMP);
  return jump === undefined ? null : kg + jump;
}

/** Reps that show the smallest jump is within reach even though it is a large one: then `low` reps fit the heavier weight. */
function repsBeforeJump(kg: number, load: Extract<Load, { kind: "weight" }>, [low, high]: readonly [number, number]): number {
  const ratio = totalWeight(kg + load.grain, load) / totalWeight(kg, load);
  const enough = Math.ceil(repsAt(ratio * epley(low)) - 1e-9) - RESERVE;
  return Math.min(MOST_REPS, Math.max(high + 2, enough));
}

/**
 * What to do next time, by double progression: fill the rep range first, then
 * add weight and start again at the bottom of the range. `history` holds
 * earlier days only, newest first; `level` is how fresh the owner is today.
 * `phase` is "light" in a recovery week and "new" when the rep range has
 * changed since the last log. `away` counts the days since this exercise and
 * since any lifting; without it both follow from `history`, which may leave
 * out days that say nothing about progress.
 */
export function suggestNext({
  target,
  load,
  history,
  day,
  level,
  phase = null,
  away,
}: {
  target: Target;
  load: Load;
  history: readonly SetLog[];
  day: string;
  level: AdviceLevel | null;
  phase?: "light" | "new" | null;
  away?: { exercise: number; lifting: number };
}): Suggestion {
  const [low, high] = toRange(target.amount);
  const [minSets, maxSets] = toRange(target.sets);
  const unit = target.unit === "seconds" ? "giây" : "lần";
  const last = history.find((log) => log.sets.length > 0);

  if (!last) {
    const reason =
      load.kind === "weight"
        ? `Chọn mức tạ làm được ${high} ${unit} mà vẫn còn dư ${phase === "light" ? "4" : "2–3"} lần.`
        : "Làm đủ mức này với tư thế đúng.";
    return { kind: "first", sets: maxSets, kg: null, amount: low, reason };
  }

  /** The logged weight that makes `share` of what `kg` moves. */
  const scaled = (kg: number, share: number) => loggedWeight(totalWeight(kg, load) * share, load);
  /** The nearest weight there is. It stays the same when one step down is far more than asked for, and with an empty bar. */
  const lighter = (kg: number | null, share = BACK_OFF) => {
    if (kg === null || kg === 0 || load.kind !== "weight") return kg;
    const nearest = Math.max(load.grain, Math.round(scaled(kg, share) / load.grain) * load.grain);
    return Math.min(kg, Math.max(load.bar ?? 0, nearest));
  };

  const sinceLast = daysBetween(last.day, day);
  const { exercise: idle, lifting } = away ?? { exercise: sinceLast, lifting: sinceLast };
  const comeback = BREAKS.find(({ days }) => lifting > days);
  const usual = comeback ? restart(comeback.share, comeback.reason) : phase === "light" ? lightWeek() : progress();
  if (level === "reduced" || level === "recover") {
    const before = topWeight(last.sets);
    const kg = comeback ? usual.kg : lighter(before);
    return {
      kind: "lighter",
      sets: Math.max(1, usual.sets - 1),
      kg,
      amount: low,
      reason: comeback ? `${comeback.reason} Sáng nay còn mệt nên bớt thêm một hiệp.` : `Sáng nay cơ thể còn mệt: bớt một hiệp${kg === before ? "" : " và giảm tạ"}.`,
    };
  }
  if (usual.kind === "increase" && (level === "steady" || lifting > PAUSE_DAYS)) {
    const why = level === "steady" ? "hôm nay cơ thể ở mức trung bình" : "bạn vừa nghỉ tạ hơn 2 tuần";
    return { ...usual, kind: "repeat", kg: topWeight(last.sets), amount: high, reason: `Lần trước đã đủ điều kiện tăng, nhưng ${why} nên giữ nguyên.` };
  }
  return usual;

  function restart(share: number, reason: string): Suggestion {
    return { kind: "back_off", sets: minSets, kg: lighter(topWeight((last as SetLog).sets), share), amount: low, reason };
  }

  function lightWeek(): Suggestion {
    const kg = topWeight((last as SetLog).sets);
    return { kind: "lighter", sets: maxSets, kg, amount: low, reason: `Tuần nhẹ: ${kg === null ? "" : "giữ mức tạ, "}bớt một nửa số hiệp.` };
  }

  function progress(): Suggestion {
    const { sets, rir } = last as SetLog;
    const working = workingSets(sets);
    const kg = topWeight(sets);
    const least = Math.min(...working.map((set) => set.amount));
    const base = { sets: Math.max(minSets, Math.min(maxSets, Math.max(working.length, minSets))) };

    if (idle > LAYOFF_DAYS) {
      return { ...base, kind: "back_off", kg: lighter(kg), amount: low, reason: "Đã hơn 3 tuần chưa tập bài này nên bắt đầu lại từ mức thấp." };
    }

    if (phase === "new" && kg !== null && load.kind === "weight") {
      const share = Math.min(epley(least) / epley(low + RESERVE), 1 + MAX_JUMP);
      const next = Math.max(Math.min(kg, load.bar ?? 0), roundDown(scaled(kg, share), load.grain));
      const range = low === high ? low : `${low}–${high}`;
      return {
        kind: next > kg ? "increase" : next < kg ? "back_off" : "repeat",
        sets: maxSets,
        kg: next,
        amount: low,
        reason: `Chu kỳ mới tập ${range} lần. Mức tạ tính từ lần trước.`,
      };
    }

    const complete = working.length >= minSets && least >= high;
    if (complete && rir !== null && rir <= 1) {
      return { ...base, kind: "repeat", kg, amount: high, reason: "Lần trước đủ số lần nhưng gần hết sức. Giữ mức này tới khi hiệp cuối còn dư 2 lần." };
    }
    if (complete) {
      if (load.kind === "weight" && kg !== null) {
        const ready = repsBeforeJump(kg, load, [low, high]);
        const heavier = nextWeight(kg, load) ?? (least >= ready ? kg + load.grain : null);
        if (heavier !== null) {
          return { ...base, sets: maxSets, kind: "increase", kg: heavier, amount: low, reason: `Lần trước đủ ${high} ${unit} ở mọi hiệp nên tăng tạ.` };
        }
        return { ...base, kind: "more", kg, amount: Math.min(ready, least + 2), reason: `Tăng tạ lúc này là quá 10%. Làm được ${ready} ${unit} mỗi hiệp rồi mới tăng.` };
      }
      const more = least + (load.kind === "hold" ? 5 : 1);
      return { ...base, sets: maxSets, kind: "increase", kg, amount: more, reason: `Lần trước đủ mức ở mọi hiệp nên thêm ${more - least} ${unit}.` };
    }

    if (least < low) {
      const before = history.filter((log) => log.sets.length > 0)[1];
      const missedTwice = before !== undefined && Math.min(...workingSets(before.sets).map((set) => set.amount)) < low;
      if (missedTwice && kg !== null && load.kind === "weight") {
        const less = lighter(kg);
        if (less === kg) return { ...base, kind: "repeat", kg, amount: low, reason: `Hai buổi liền có hiệp dưới ${low} ${unit}. Nấc nhẹ hơn là giảm quá nhiều nên giữ mức này.` };
        return { ...base, kind: "back_off", kg: less, amount: high, reason: `Hai buổi liền có hiệp dưới ${low} ${unit}. Giảm tạ để lấy lại đà.` };
      }
      return { ...base, kind: "repeat", kg, amount: low, reason: `Lần trước có hiệp dưới ${low} ${unit}. Giữ nguyên và làm đủ trước đã.` };
    }

    if (working.length < minSets && least >= high) {
      return { ...base, sets: maxSets, kind: "more", kg, amount: high, reason: `Lần trước mới có ${working.length} hiệp${kg === null ? "" : ` ở ${formatKg(kg, load)}`}. Làm đủ ${minSets} hiệp ở mức này rồi mới tăng.` };
    }

    const amount = Math.min(high, least + (load.kind === "hold" ? 5 : 1));
    const goal = load.kind === "weight" ? "rồi mới tăng tạ" : "rồi mới tăng tiếp";
    return { ...base, sets: maxSets, kind: "more", kg, amount, reason: `Lần trước chưa đủ ${high} ${unit} ở mọi hiệp. Làm đủ ${goal}.` };
  }
}

/** The most reps the estimate below holds for. */
const ESTIMATE_REPS = 10;

/**
 * Estimated one-rep maximum by Epley's formula, from the best set. It is meant
 * for sets to exhaustion, so the reps left after the last set (`rir`) count as
 * done. Rough above 10 reps: a day of longer sets has no estimate, and a longer
 * set next to others counts as 10. A single without any left is the maximum.
 */
export function estimatedMax(sets: readonly LoggedSet[], rir: number | null = null): number | null {
  if (!sets.some(({ kg, amount }) => kg !== null && amount <= ESTIMATE_REPS)) return null;
  const estimates = sets.flatMap(({ kg, amount }, index) => {
    if (kg === null) return [];
    const reps = Math.min(amount, ESTIMATE_REPS) + (index === sets.length - 1 ? (rir ?? 0) : 0);
    return kg * (reps === 1 ? 1 : epley(reps));
  });
  return Math.round(Math.max(...estimates));
}

/** Kilograms moved, with both hands and both legs. A bar of unknown weight is left out. */
export function tonnage(sets: readonly LoggedSet[], load: Load): number {
  const moves = load.kind === "weight" ? (load.moves ?? 1) : 0;
  return sets.reduce((sum, set) => sum + (set.kg ?? 0) * moves * set.amount, 0);
}

/**
 * "60 kg × 8, 8, 7", "30, 30 giây" or, with different weights, "50 kg × 8 · 60 kg × 6, 6".
 * Non-breaking spaces keep a weight with its first reps when the line wraps.
 */
export function formatSets(sets: readonly LoggedSet[], load: Load): string {
  const groups: { kg: number | null; amounts: number[] }[] = [];
  for (const { kg, amount } of sets) {
    const current = groups.at(-1);
    if (current && current.kg === kg) current.amounts.push(amount);
    else groups.push({ kg, amounts: [amount] });
  }
  return groups
    .map(({ kg, amounts }) => {
      const list = amounts.join(", ");
      if (kg !== null) return `${formatKg(kg, load)} × `.replaceAll(" ", "\u00a0") + list;
      return load.kind === "hold" ? `${list} giây` : `${list} lần`;
    })
    .join("\u00a0· ");
}

/** "62,5 kg", or "12,5 kg/bên" for a lift that counts one side. */
export function formatKg(kg: number, load?: Load): string {
  return `${String(kg).replace(".", ",")} kg${load && countsPerSide(load) ? "/bên" : ""}`;
}

/** Seconds rested before each set, or null for the first one and for gaps too long to be a rest. */
export function restsTaken(sets: readonly LoggedSet[]): (number | null)[] {
  const LONGEST = 15 * 60;
  return sets.map(({ at }, index) => {
    const previous = sets[index - 1]?.at;
    if (!at || !previous) return null;
    const seconds = Math.round((Date.parse(at) - Date.parse(previous)) / 1000);
    return seconds > 0 && seconds <= LONGEST ? seconds : null;
  });
}
