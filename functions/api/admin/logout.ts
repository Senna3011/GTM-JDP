import { clearAuthCookie } from '../../auth';

interface Env {}

const json = (status: number, body: unknown, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request } = context;
  const cookie = clearAuthCookie(request);
  return json(200, { success: true }, { 'Set-Cookie': cookie });
};