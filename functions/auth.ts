interface Env {
  ADMIN_TOKEN?: string;
  AUTH_SECRET?: string;
}

const COOKIE_NAME = 'admin_auth';
const COOKIE_MAX_AGE = 8 * 60 * 60; // 8 hours

function isLocalRequest(request: Request): boolean {
  const url = request.url;
  return url.includes('localhost') || url.includes('127.0.0.1') || url.includes('[::1]');
}

async function getKey(env: Env): Promise<CryptoKey> {
  const secret = env.AUTH_SECRET || env.ADMIN_TOKEN || 'dev-secret-change-in-production';
  const encoder = new TextEncoder();
  const keyData = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  return crypto.subtle.importKey('raw', keyData, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function createAuthCookie(request: Request, env: Env): Promise<string> {
  const key = await getKey(env);
  const payload = { timestamp: Date.now() };
  const encoder = new TextEncoder();
  const data = encoder.encode(JSON.stringify(payload));
  const signature = await crypto.subtle.sign('HMAC', key, data);
  const combined = new Uint8Array(data.length + signature.byteLength);
  combined.set(data);
  combined.set(new Uint8Array(signature), data.length);
  const token = btoa(String.fromCharCode(...combined));
  const secureFlag = isLocalRequest(request) ? '' : 'Secure; ';
  return `${COOKIE_NAME}=${token}; HttpOnly; ${secureFlag}SameSite=Strict; Path=/; Max-Age=${COOKIE_MAX_AGE}`;
}

export async function verifyAuthCookie(request: Request, env: Env): Promise<boolean> {
  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return false;

  const match = cookieHeader.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  if (!match) return false;

  try {
    const key = await getKey(env);
    const token = match[1];
    const combined = new Uint8Array(atob(token).split('').map(c => c.charCodeAt(0)));
    const dataLength = combined.length - 32; // HMAC-SHA256 = 32 bytes
    const data = combined.slice(0, dataLength);
    const signature = combined.slice(dataLength);

    const valid = await crypto.subtle.verify('HMAC', key, signature, data);
    if (!valid) return false;

    const payload = JSON.parse(new TextDecoder().decode(data));
    const age = Date.now() - payload.timestamp;
    return age < COOKIE_MAX_AGE * 1000;
  } catch {
    return false;
  }
}

export function clearAuthCookie(request: Request): string {
  const secureFlag = isLocalRequest(request) ? '' : 'Secure; ';
  return `${COOKIE_NAME}=; HttpOnly; ${secureFlag}SameSite=Strict; Path=/; Max-Age=0`;
}

export async function verifyAdminToken(token: string, env: Env): Promise<boolean> {
  return token === env.ADMIN_TOKEN;
}