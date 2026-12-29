/**
 * Makes the iPhone's status bar as dark as the top of every screen. iOS 26 and later take its colour from a fixed bar
 * at the top of the page if that is opaque, about as wide as the page and over 10px high, and then lay no blur below it.
 * Needs the "default" status bar style. See https://github.com/rexdotsh/ios-pwa-top-blur.
 */
export function StatusBarColour() {
  return <div aria-hidden="true" data-status-bar className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[max(env(safe-area-inset-top),0.75rem)] bg-stage" />;
}
