import { useState } from "react";

type FormStart = {
  day: string;
  /** Changes whenever the saved record does. */
  version: string;
  /** Opened for today rather than for a day the owner picked. */
  isToday: boolean;
};

/**
 * What a form starts out with. It follows the server, except when the day turns
 * over while the owner is typing: then the form keeps its day until they say so.
 */
export function useSteadyForm<T extends FormStart>(latest: T, isFilledIn = false) {
  const [shown, setShown] = useState(latest);
  const [touched, setTouched] = useState(false);

  const turnedOver = shown.isToday && latest.isToday && shown.day !== latest.day;
  const isKept = turnedOver && (touched || isFilledIn);

  function moveOn() {
    setShown(latest);
    setTouched(false);
  }

  const isStale = !isKept && (shown.day !== latest.day || shown.version !== latest.version || shown.isToday !== latest.isToday);
  if (isStale) moveOn();

  return { start: isStale ? latest : shown, isKept, isTouched: touched, moveOn, touch: () => setTouched(true) };
}
