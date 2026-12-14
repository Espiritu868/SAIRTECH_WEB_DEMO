import { NextResponse } from 'next/server';
import crypto from 'crypto';

export async function POST(req: Request) {
  try {
    const { otp, hash, timestamp } = await req.json();

    if (!otp || !hash || !timestamp) {
      return NextResponse.json({ success: false, error: 'Datos incompletos' }, { status: 400 });
    }

    // Check expiration (10 minutes)
    const now = Date.now();
    if (now - timestamp > 10 * 60 * 1000) {
      return NextResponse.json({ success: false, error: 'El código OTP ha expirado.' });
    }

    const SECRET = process.env.OTP_SECRET || 'sairtech_secure_otp_key_2026';
    const expectedHash = crypto.createHmac('sha256', SECRET).update(`${otp}:${timestamp}`).digest('hex');

    if (hash === expectedHash) {
      return NextResponse.json({ success: true });
    } else {
      return NextResponse.json({ success: false, error: 'Código OTP incorrecto.' });
    }

  } catch (error: any) {
    console.error("Error verificando OTP:", error);
    return NextResponse.json({ success: false, error: 'Error del servidor al verificar OTP' }, { status: 500 });
  }
}
