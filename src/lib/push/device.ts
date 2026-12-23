/** Browser side of push notifications: whether this device can get them and whether it does. */
export type DeviceState = "unsupported" | "needs-install" | "blocked" | "off" | "on";

function isInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
}

/** iPads report themselves as Macs, but Macs have no touch screen. */
function isIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export async function deviceState(): Promise<DeviceState> {
  // iOS offers push only to apps opened from the Home Screen.
  if (isIos() && !isInstalled()) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return (await currentSubscription()) && Notification.permission === "granted" ? "on" : "off";
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration ? registration.pushManager.getSubscription() : null;
}

/** Asks for permission, so it has to run from a tap. Returns null when the owner says no. */
export async function subscribe(loadPublicKey: () => Promise<string>): Promise<PushSubscription | null> {
  // Asked before anything else: after waiting for the network, Safari no longer counts this as part of the tap.
  if ((await Notification.requestPermission()) !== "granted") return null;
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: await loadPublicKey() });
}
