/** Where a lift sits on its workout's page, for links and for scrolling to it. */
export type LiftLink = { href: string; anchor: string };

/** Several workouts can be in the document at once, all but one hidden, so the id names the workout too. */
export function liftLink(session: string, day: string, exercise: string): LiftLink {
  return { href: `/workouts/${session}?day=${day}`, anchor: `lift-${session}-${day}-${exercise}` };
}

/** What is to be done next in a lift carries this attribute: its first open set, or the question after the last one. */
const NEXT_STEP = "[data-next]";

const isShown = (element: Element) => element.getClientRects().length > 0;

const gentle = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

/** Longer than a double tap takes. */
const DOUBLE_TAP_MS = 700;
/** No scroll event for this long means the page is at rest. */
const AT_REST_MS = 100;

/** While the page moves by itself it takes no taps: the second of a double tap would land on whatever comes under the finger. */
function holdTaps(lift: Element): void {
  const screen = lift.closest("main") ?? document.body;
  const until = performance.now() + DOUBLE_TAP_MS;
  const release = () => {
    window.removeEventListener("scroll", hold);
    screen.style.pointerEvents = "";
  };
  let timer = window.setTimeout(release, DOUBLE_TAP_MS);
  function hold() {
    screen.style.pointerEvents = "none";
    window.clearTimeout(timer);
    timer = window.setTimeout(release, Math.max(AT_REST_MS, until - performance.now()));
  }
  window.addEventListener("scroll", hold, { passive: true });
}

/** Scrolls only as far as it takes to see the next step. Its `scroll-margin` keeps it above the timer. */
export function showNextStep(lift: Element): void {
  holdTaps(lift);
  lift.querySelector(NEXT_STEP)?.scrollIntoView({ block: "nearest", behavior: gentle() });
}

/** Shows a lift from its top, or from further down when its next step would stay behind the timer. False when it is not on this screen. */
export function showLift(anchor: string, behavior = gentle()): boolean {
  const lift = document.getElementById(anchor);
  if (!lift || !isShown(lift)) return false;
  const next = lift.querySelector(NEXT_STEP);
  const toTop = lift.getBoundingClientRect().top - parseFloat(getComputedStyle(lift).scrollMarginTop);
  const toNext = next ? next.getBoundingClientRect().bottom + parseFloat(getComputedStyle(next).scrollMarginBottom) - window.innerHeight : toTop;
  holdTaps(lift);
  window.scrollBy({ top: Math.max(toTop, toNext), behavior });
  return true;
}
