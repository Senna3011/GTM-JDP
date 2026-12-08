import { createAuthCookie, verifyAdminToken } from '../auth';

interface Env {
  ADMIN_TOKEN?: string;
  AUTH_SECRET?: string;
}

const json = (status: number, body: unknown, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  let body: { token?: string };
  try {
    body = await request.json();
  } catch {
    return json(400, { success: false, error: 'Invalid JSON' });
  }

  const token = body.token?.trim();
  if (!token) {
    return json(400, { success: false, error: 'Token required' });
  }

  const valid = await verifyAdminToken(token, env);
  if (!valid) {
    return json(401, { success: false, error: 'Invalid token' });
  }

  const cookie = await createAuthCookie(request, env);
  return json(200, { success: true }, { 'Set-Cookie': cookie });
};