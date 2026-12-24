"use client";

import { useEffect } from "react";
import { registerWorker } from "@/lib/service-worker";

/** Saves the page for when there is no connection, from the first time the app is opened. */
export function OfflineSupport() {
  useEffect(() => {
    // Without it the app works as before, so a browser that refuses is no reason to complain.
    if ("serviceWorker" in navigator) registerWorker().catch(() => {});
  }, []);
  return null;
}
