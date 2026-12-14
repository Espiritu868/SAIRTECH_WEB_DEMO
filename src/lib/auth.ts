import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";

const SECRET_KEY = process.env.JWT_SECRET || "sairtech_ultra_secure_secret_2026";
const key = new TextEncoder().encode(SECRET_KEY);

export async function createSession(userId: number, userName: string, rol: string) {
  // Configurado para durar 7 días en el JWT (sincronizado con la extensión de cookie en proxy.ts)
  const session = await new SignJWT({ userId, userName, rol })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(key);

  const cookieStore = await cookies();
  // Al NO proveer 'expires', esta cookie se convierte en una 'Session Cookie'
  // que el navegador eliminará automáticamente al cerrarse por completo.
  cookieStore.set("sairtech_session", session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

export async function verifySession(session: string | undefined = "") {
  try {
    if (!session) return null;
    const { payload } = await jwtVerify(session, key, {
      algorithms: ["HS256"],
    });
    return payload;
  } catch (error) {
    return null;
  }
}

export async function getSession() {
  const cookieStore = await cookies();
  const session = cookieStore.get("sairtech_session")?.value;
  return await verifySession(session);
}

export async function deleteSession() {
  const cookieStore = await cookies();
  cookieStore.delete("sairtech_session");
}
