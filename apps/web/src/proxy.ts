import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/** Cheap gate for the backoffice: real authorization happens server-side in every page/action. */
export function proxy(req: NextRequest) {
  const cookie = getSessionCookie(req, { cookiePrefix: "ba" });
  if (!cookie) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*", "/onboarding", "/admin/:path*", "/suspended"] };
