import { NextRequest, NextResponse } from 'next/server';
import { createSign } from 'crypto';
import { readFileSync } from 'fs';
import path from 'path';

export async function GET(request: NextRequest) {
  try {
    const message = request.nextUrl.searchParams.get('message');
    if (!message) {
      return new NextResponse('Missing message parameter', { status: 400 });
    }

    // Leer la clave privada del servidor (nunca se expone al cliente)
    const privateKeyPath = path.join(process.cwd(), 'src', 'lib', 'qz-private-key.pem');
    const privateKey = readFileSync(privateKeyPath, 'utf8');

    // Firmar el mensaje con SHA512
    const sign = createSign('SHA512');
    sign.update(message);
    const signature = sign.sign(privateKey, 'base64');

    return new NextResponse(signature, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' }
    });
  } catch (error) {
    
    console.error('Error firmando mensaje QZ Tray:', error);
    return new NextResponse('Error signing message', { status: 500 });
  }
}
