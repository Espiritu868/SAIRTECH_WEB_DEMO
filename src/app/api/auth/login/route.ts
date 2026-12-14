import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { createSession } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const password = typeof body?.password === 'string' ? body.password : '';
    const identifier = typeof body?.usuario === 'string'
      ? body.usuario.trim()
      : (typeof body?.email === 'string' ? body.email.trim() : '');

    if (!password) {
      return NextResponse.json({ success: false, error: 'Por favor, ingrese su contraseña.' }, { status: 400 });
    }

    let loggedInUser = null;

    if (identifier) {
      const candidate = await prisma.usuarios.findFirst({
        where: { usuario: identifier, estado: 'Activo' }
      });
      if (candidate?.password_hash) {
        const isMatch = await bcrypt.compare(password, candidate.password_hash);
        if (isMatch) {
          loggedInUser = candidate;
        }
      }
    } else {
      // Buscar entre todos los usuarios activos a quién pertenece la contraseña (Firma Digital)
      const usuarios = await prisma.usuarios.findMany({ where: { estado: 'Activo' } });

      const matchPromises = usuarios.map(async (u) => {
        if (u.password_hash) {
          const isMatch = await bcrypt.compare(password, u.password_hash);
          if (isMatch) return u;
        }
        return null;
      });

      const results = await Promise.all(matchPromises);
      loggedInUser = results.find(u => u !== null) || null;
    }

    if (!loggedInUser) {
      return NextResponse.json({ success: false, error: 'Credenciales inválidas. Contraseña no encontrada.' }, { status: 401 });
    }

    // Crear sesión (Cookie)
    await createSession(loggedInUser.id_usuario, loggedInUser.usuario, loggedInUser.rol || 'Tecnico');

    return NextResponse.json({ success: true, redirect: '/' });

  } catch (error: any) {
    console.error("Error en login:", error);
    return NextResponse.json({ success: false, error: 'Error interno del servidor.' }, { status: 500 });
  }
}
