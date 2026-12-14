import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

export async function GET(request: NextRequest) {
  try {
    const requestString = request.nextUrl.searchParams.get('request');
    if (!requestString) {
      return new NextResponse('Missing request parameter', { status: 400 });
    }

    const base64Key = process.env.QZ_PRIVATE_KEY_B64;
    if (!base64Key) {
      console.error("Missing QZ_PRIVATE_KEY_B64 in env");
      return new NextResponse('Server configuration error', { status: 500 });
    }

    const privateKey = Buffer.from(base64Key, 'base64').toString('utf8');
    
    // QZ Tray signature expects SHA-512
    const sign = crypto.createSign('SHA512');
    sign.update(requestString);
    sign.end();
    
    const signature = sign.sign(privateKey, 'base64');
    
    return new NextResponse(signature, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch (error) {
    console.error("QZ Signature error:", error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
