// Simple in-memory OTP store for Next.js backend
// Note: En un ambiente serverless de Vercel esto puede borrarse, 
// pero como se ejecuta en un servidor Node.js/Windows local, es suficiente.

type OTPData = {
  code: string;
  expiresAt: number;
  email: string;
};

const store = new Map<string, OTPData>();

export function saveOTP(sessionId: string, email: string, code: string) {
  store.set(sessionId, {
    code,
    email,
    expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutos
  });
}

export function verifyOTP(sessionId: string, code: string): boolean {
  const data = store.get(sessionId);
  if (!data) return false;
  if (data.expiresAt < Date.now()) {
    store.delete(sessionId);
    return false;
  }
  if (data.code === code) {
    store.delete(sessionId);
    return true;
  }
  return false;
}
