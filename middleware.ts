import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { ADMIN_COOKIE, isValidAdminToken } from "@/lib/admin-session";
import { demoRoute, isDemoOnly } from "@/lib/demo/mode";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 시연 전용(lib/demo/mode.ts): 실제 공고·로그인·관리자를 열지 않고 /demo로 보낸다
  if (isDemoOnly()) {
    const route = demoRoute(pathname);
    if (route === "pass") return NextResponse.next();
    if (route === "block") return new NextResponse(null, { status: 404 });
    return NextResponse.redirect(new URL("/demo", request.url), 307);
  }

  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  if (isAdmin && pathname !== "/admin/login" && !(await isValidAdminToken(request.cookies.get(ADMIN_COOKIE)?.value))) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // 시연 전용일 때 모든 화면을 봐야 해서 넓게 잡는다. 그림·스크립트 파일은 뺀다.
  matcher: ["/((?!_next/static|_next/image|brand/|icons/|favicon.ico).*)"],
};
