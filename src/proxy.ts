import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/dashboard")) {
    const { response, user, isEnabled } = await updateSession(request);

    if (!user || !isEnabled) {
      const loginUrl = new URL("/login", request.url);
      if (!isEnabled && user === null) {
        loginUrl.searchParams.set("reason", "auth");
      }
      return NextResponse.redirect(loginUrl);
    }

    return response;
  }

  if (pathname === "/login") {
    const { response, user, isEnabled } = await updateSession(request);
    if (user && isEnabled) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/login"],
};
