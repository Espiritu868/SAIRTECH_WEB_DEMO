import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import crypto from 'crypto';
import { getCorreosDestino } from '@/lib/notificaciones';

export async function POST(req: Request) {
  try {
    const { action, storeName, targetEmail } = await req.json();

    // Determinar correo destino desde la BD o el solicitado
    const correosDisponibles = await getCorreosDestino('otp');
    const destinatario = (targetEmail && correosDisponibles.includes(targetEmail.toLowerCase().trim()))
      ? targetEmail.toLowerCase().trim()
      : (correosDisponibles[0] || 'chavesramiresever@gmail.com');

    // Generate a 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const timestamp = Date.now();

    const SECRET = process.env.OTP_SECRET || 'sairtech_secure_otp_key_2026';
    const otpHash = crypto.createHmac('sha256', SECRET).update(`${otp}:${timestamp}`).digest('hex');

    // Setup Nodemailer
    const smtpUser = process.env.SMTP_USER || 'caesolutions504@gmail.com';
    const smtpPass = process.env.SMTP_PASS || 'rerw fogr seqo lmcc';
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });

    const mailOptions = {
      from: `SairTech Security <${smtpUser}>`,
      to: destinatario,
      subject: `Código de Seguridad OTP - SairTech`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
          <h2 style="color: #0ea5e9; text-align: center;">Autorización Requerida</h2>
          <p>Se ha solicitado una acción crítica en el sistema SairTech.</p>
          <p><strong>Acción:</strong> ${action}</p>
          <p><strong>Sucursal:</strong> ${storeName || 'Administración'}</p>
          
          <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; text-align: center; margin: 20px 0;">
            <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #0f172a;">${otp}</span>
          </div>
          
          <p style="color: #64748b; font-size: 12px; text-align: center;">Este código expirará en 10 minutos. Si tú no solicitaste esto, ignora este correo.</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);

    return NextResponse.json({ success: true, hash: otpHash, timestamp, sentTo: destinatario });

  } catch (error: any) {
    console.error("Error enviando OTP:", error);
    return NextResponse.json({ success: false, error: 'Error enviando el correo OTP' }, { status: 500 });
  }
}
