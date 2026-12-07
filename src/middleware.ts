import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, verifyToken, type AdminClaims } from "@/lib/jwt";

/** Protege /admin/* (páginas) e /api/admin/* (APIs), exceto login. */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/admin");
  if (pathname === "/admin/login" || pathname === "/api/admin/session") return NextResponse.next();

  const session = await verifyToken<AdminClaims>(req.cookies.get(ADMIN_COOKIE)?.value, "admin");
  if (session) return NextResponse.next();

  if (isApi) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = pathname !== "/admin" ? `?next=${encodeURIComponent(pathname)}` : "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/admin/:path*", "/api/admin/:path*"] };
