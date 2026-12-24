import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveResult, SetsToSave } from "./set-queue";

const sets = (changes: Partial<SetsToSave> = {}): SetsToSave => ({
  day: "2026-11-16",
  session: "strength_a",
  exercise: "back-squat",
  perSide: false,
  sets: [{ kg: 60, amount: 6, at: null }],
  rir: null,
  ...changes,
});

/** The queue as a freshly opened app has it. */
async function openApp() {
  vi.resetModules();
  return import("./set-queue");
}

const storage = new Map<string, string>();
const stored = () => Object.values(JSON.parse(storage.get("unsent-sets") ?? "{}") as Record<string, { state: string; sets: unknown[] }>);
const newPhone = () => Object.assign(new EventTarget(), { visibilityState: "visible" });

beforeEach(() => {
  vi.useFakeTimers();
  storage.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", newPhone());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("unsent sets", () => {
  it("are stored before they are sent, and forgotten once saved", async () => {
    const queue = await openApp();
    const send = vi.fn(async (): Promise<SaveResult> => ({ ok: true }));
    queue.startSending(send);
    queue.saveSetsSoon(sets());
    expect(stored()).toHaveLength(1);
    await vi.runAllTimersAsync();
    expect(send).toHaveBeenCalledExactlyOnceWith(sets());
    expect(stored()).toHaveLength(0);
  });

  it("survive a lost connection and a reload, and go out when the network is back", async () => {
    const before = await openApp();
    before.startSending(async () => Promise.reject(new TypeError("Failed to fetch")));
    before.saveSetsSoon(sets());
    before.saveSetsSoon(sets({ exercise: "bench-press", perSide: true }));
    await vi.advanceTimersByTimeAsync(100);
    expect(stored().map(({ state }) => state)).toEqual(["waiting", "waiting"]);
    vi.clearAllTimers();

    const after = await openApp();
    const sent: string[] = [];
    after.startSending(async ({ exercise }) => {
      sent.push(exercise);
      return { ok: true };
    });
    await vi.runAllTimersAsync();
    expect(sent).toEqual(["back-squat", "bench-press"]);
    expect(stored()).toHaveLength(0);
  });

  it("treat a send cut off by closing the app as not sent", async () => {
    const before = await openApp();
    before.startSending(() => new Promise(() => {}));
    before.saveSetsSoon(sets());
    await vi.advanceTimersByTimeAsync(100);
    const after = await openApp();
    expect(after.parseQueue(JSON.parse(storage.get("unsent-sets") ?? "null"))).toMatchObject({ "2026-11-16 back-squat": { state: "waiting" } });
  });

  it("send the newest sets after a change on the way", async () => {
    const queue = await openApp();
    const sent: number[] = [];
    queue.startSending(async (input) => {
      sent.push(input.sets.length);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return { ok: true };
    });
    const two = sets({ sets: [...sets().sets, ...sets().sets] });
    queue.saveSetsSoon(sets());
    await vi.advanceTimersByTimeAsync(500);
    queue.saveSetsSoon(two);
    await vi.runAllTimersAsync();
    expect(sent).toEqual([1, 2]);
    expect(stored()).toHaveLength(0);
  });

  it("stay on the phone when the server refuses them, without asking again and again", async () => {
    const queue = await openApp();
    const send = vi.fn(async (input: SetsToSave): Promise<SaveResult> => (input.exercise === "back-squat" ? { ok: false, reason: "invalid" } : { ok: true }));
    queue.startSending(send);
    queue.saveSetsSoon(sets());
    queue.saveSetsSoon(sets({ exercise: "push-up" }));
    await vi.runAllTimersAsync();
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.runAllTimersAsync();
    expect(send).toHaveBeenCalledTimes(2);
    expect(stored().map(({ state }) => state)).toEqual(["invalid"]);
    queue.dropUnsent(sets());
    expect(stored()).toHaveLength(0);
  });

  it("try again on their own, and at once when the phone is online", async () => {
    const queue = await openApp();
    let online = false;
    const send = vi.fn(async (): Promise<SaveResult> => (online ? { ok: true } : Promise.reject(new TypeError("Load failed"))));
    queue.startSending(send);
    queue.saveSetsSoon(sets());
    await vi.advanceTimersByTimeAsync(25_000);
    expect(send.mock.calls.length).toBeGreaterThan(1);
    online = true;
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(stored()).toHaveLength(0);
  });

  it("ignore broken storage", async () => {
    storage.set("unsent-sets", '{"a": 1, "b": null, "c": {"day": "2026-11-16"}}');
    const queue = await openApp();
    expect(queue.parseQueue(JSON.parse(storage.get("unsent-sets") ?? ""))).toEqual({});
    expect(queue.parseQueue("x")).toBeNull();
  });
});
