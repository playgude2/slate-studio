import { NextResponse, type NextRequest } from "next/server";

/**
 * A cheap first gate, not the real one.
 *
 * Middleware runs on the edge runtime, which cannot open SQLite — so this only
 * checks that a session cookie is *present* and bounces obviously-signed-out
 * visitors before they hit a server component. The authoritative check (does
 * this cookie map to a live session?) happens in `requireUser()` inside the
 * (app) layout and every API route.
 *
 * A forged cookie therefore gets past middleware and is rejected a few
 * milliseconds later — which is correct, just not the fast path.
 */
const SESSION_COOKIE = "slate_session";

export function middleware(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  // Send the visitor back where they were headed once they sign in.
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/studio/:path*", "/videos/:path*"],
};
