import { onRequestPost as submitLead } from './functions/api/leads/submit';
import { onRequestPost as updateLeadStatus } from './functions/api/leads/status';
import { onRequestGet as exportLeads } from './functions/api/leads/export';

interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  ADMIN_TOKEN?: string;
  [key: string]: unknown;
}

function checkAdminAuth(request: Request, env: Env): boolean {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7);
  return token === env.ADMIN_TOKEN;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/leads/submit' && request.method === 'POST') {
      return submitLead({ request, env, ctx } as never);
    }

    if (url.pathname.startsWith('/api/leads/') && url.pathname.endsWith('/status') && request.method === 'POST') {
      if (!checkAdminAuth(request, env)) {
        return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return updateLeadStatus({ request, env, ctx } as never);
    }

    if (url.pathname === '/api/leads/export' && request.method === 'GET') {
      if (!checkAdminAuth(request, env)) {
        return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return exportLeads({ request, env, ctx } as never);
    }

    return env.ASSETS.fetch(request);
  },
};