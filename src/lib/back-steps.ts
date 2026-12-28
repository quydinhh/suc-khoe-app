"use client";

import { useEffect, useEffectEvent } from "react";

/**
 * A swipe from the left edge of the iPhone goes one entry back in the browser's
 * history. These keep that the same as one step back on the screen.
 */

/** The part of the Navigation API used here. TypeScript does not know it yet, and before iOS 26.2 there is none. */
type Entry = { url: string | null; index: number };
type EntryChange = Event & { from: Entry; navigationType: string | null };
type History = {
  currentEntry: Entry | null;
  entries: () => Entry[];
  addEventListener: (type: "currententrychange", listener: (event: EntryChange) => void) => void;
  removeEventListener: (type: "currententrychange", listener: (event: EntryChange) => void) => void;
};

function navigationApi(): History | undefined {
  return (window as { navigation?: History }).navigation;
}

/** What to do on a step back while something is open over the screen. */
let coverStep: (() => void) | null = null;

function addCoverStep(onStepBack: () => void) {
  // One that was closed by hand leaves its entry behind, which then serves the next.
  if (!window.history.state?.over) {
    window.history.replaceState({ covered: true }, "");
    window.history.pushState({ over: true }, "");
  }
  coverStep = onStepBack;
}

/** While `open`, a step back calls `onStepBack` and stays on this screen. */
export function useCoverStep(open: boolean, onStepBack: () => void) {
  const stepBack = useEffectEvent(onStepBack);
  useEffect(() => {
    if (!open) return;
    const step = () => stepBack();
    addCoverStep(step);
    return () => {
      if (coverStep === step) coverStep = null;
    };
  }, [open]);
}

/** While `open`, a step back does nothing. */
export function useNoStepBack(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const stay = () => addCoverStep(stay);
    addCoverStep(stay);
    return () => {
      if (coverStep === stay) coverStep = null;
    };
  }, [open]);
}

/** Closes what is open on a step back, and passes over entries that would show the same screen again. */
export function useBackSteps() {
  useEffect(() => {
    const navigation = navigationApi();
    let left: Entry | null = null;

    function changed({ from, navigationType }: EntryChange) {
      // Next.js rewrites the entry it arrives at before `stepped` runs.
      if (navigationType === "replace") return;
      const isBack = navigationType === "traverse" && from.index > (navigation?.currentEntry?.index ?? 0);
      left = isBack ? { url: from.url, index: from.index } : null;
    }

    function stepped({ state }: PopStateEvent) {
      if (!state?.covered && left?.url !== window.location.href) return;
      if (state?.covered) window.history.replaceState({ covered: false }, "");
      const step = coverStep;
      coverStep = null;
      if (step) step();
      else window.history.back();
    }

    navigation?.addEventListener("currententrychange", changed);
    window.addEventListener("popstate", stepped);
    return () => {
      navigation?.removeEventListener("currententrychange", changed);
      window.removeEventListener("popstate", stepped);
    };
  }, []);
}

/** How many entries back `path` is, when it is the screen this one was opened from. Otherwise 0. */
export function stepsBackTo(path: string): number {
  const navigation = navigationApi();
  const now = navigation?.currentEntry?.index ?? -1;
  const pages = navigation?.entries().map(({ url }) => url?.split("#")[0]) ?? [];
  const before = pages.slice(0, Math.max(now, 0)).findLastIndex((page) => page !== pages[now]);
  const url = pages[before];
  return url && new URL(url).pathname === path ? now - before : 0;
}
