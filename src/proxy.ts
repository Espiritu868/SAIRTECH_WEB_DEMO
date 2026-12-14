import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifySession } from '@/lib/auth';

const publicRoutes = ['/login', '/api/auth/login', '/api/test-caja'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Ignore static files, images, etc.
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon.ico') ||
    pathname.match(/\.(png|jpg|jpeg|svg|gif|webp)$/)
  ) {
    return NextResponse.next();
  }

  const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith('/verificar-garantia') || pathname.startsWith('/escaner-movil') || pathname.startsWith('/mobile-camera');
  const sessionCookie = req.cookies.get('sairtech_session')?.value;
  const session = await verifySession(sessionCookie);

  if (!session && !isPublicRoute) {
    // Si no hay sesión y no es ruta pública, al login
    return NextResponse.redirect(new URL('/login', req.nextUrl));
  }

  if (session && publicRoutes.includes(pathname)) {
    // Si ya está logueado y va al login, redirigir al inicio
    return NextResponse.redirect(new URL('/', req.nextUrl));
  }

  const response = NextResponse.next();
  
  if (session && sessionCookie) {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // Extender 7 días desde hoy
    response.cookies.set('sairtech_session', sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      expires: expiresAt,
      sameSite: "lax",
      path: "/",
    });
  }

  return response;
}

export const config = {
  matcher: ['/((?!api/otp/verify|api/otp/send|_next/static|_next/image|favicon.ico).*)'],
};
