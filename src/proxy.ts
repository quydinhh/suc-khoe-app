import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, isSignedToken, isValidSession, renewedCookie } from "@/lib/session";
import { SIGNED_OUT } from "@/lib/signed-out";

const PUBLIC_PATHS = new Set(["/login", "/setup"]);

/**
 * Optimistic redirect so signed-out visitors land on /login instead of an
 * empty shell. Data access is still guarded by requireOwner() in the DAL.
 */
export async function proxy(request: NextRequest) {
  const isPublic = PUBLIC_PATHS.has(request.nextUrl.pathname);
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  try {
    // Leaving the login page takes the full check that requireOwner() makes, or
    // a session that was ended would be sent back and forth between the two.
    const signedIn = await (isPublic ? isValidSession(token) : isSignedToken(token));
    if (!signedIn && !isPublic && request.headers.has("next-action")) {
      // A save cannot follow a redirect. This tells the page why it failed, and what was typed stays.
      return new NextResponse(SIGNED_OUT, { status: 401, headers: { "Content-Type": "text/plain" } });
    }
    if (signedIn === isPublic) return NextResponse.redirect(new URL(isPublic ? "/" : "/login", request.url));
    // Only while reading: a save may be the one that changes the password, and its cookie has to win.
    const cookie = isPublic || request.method !== "GET" ? null : await renewedCookie(token);
    if (cookie) {
      const response = NextResponse.next();
      response.cookies.set(cookie);
      return response;
    }
  } catch (error) {
    // The database did not answer. The page finds out too, and has an error screen for it.
    console.error("Could not check the session", error);
  }
  return NextResponse.next();
}

export const config = {
  // Skip the health check, the reminder schedule, the analysis endpoint (it checks its own key), signing in again, the service workers and the page they show offline, Next internals, the public text recognition files and static/metadata files.
  matcher: [
    "/((?!api/health|api/reminders|api/coach|api/session|sw.js|coach-sw.js|offline.html|_next/static|_next/image|ocr/|favicon.ico|manifest.webmanifest|icon|apple-icon|.*\\.(?:png|svg|webp|ico|webmanifest)$).*)",
  ],
};
