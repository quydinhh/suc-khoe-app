import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

const PUBLIC_PATHS = new Set(["/login", "/setup"]);

/**
 * Optimistic redirect so signed-out visitors land on /login instead of an
 * empty shell. Data access is still guarded by requireOwner() in the DAL.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const signedIn = await isValidSession(request.cookies.get(SESSION_COOKIE)?.value);

  if (!signedIn && !PUBLIC_PATHS.has(pathname)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (signedIn && PUBLIC_PATHS.has(pathname)) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip the health check, the reminder schedule, the analysis endpoint (it checks its own key), the service workers, Next internals, the public text recognition files and static/metadata files.
  matcher: [
    "/((?!api/health|api/reminders|api/coach|sw.js|coach-sw.js|_next/static|_next/image|ocr/|favicon.ico|manifest.webmanifest|icon|apple-icon|.*\\.(?:png|svg|webp|ico|webmanifest)$).*)",
  ],
};
