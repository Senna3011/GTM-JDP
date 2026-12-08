import { onRequestPost as submitLead } from './functions/api/leads/submit';
import { onRequestPost as updateLeadStatus } from './functions/api/leads/status';
import { onRequestGet as exportLeads } from './functions/api/leads/export';
import { onRequestPost as adminLogin } from './functions/api/admin/login';
import { onRequestPost as adminLogout } from './functions/api/admin/logout';
import { onRequestGet as adminStats } from './functions/api/admin/stats';
import { onRequestGet as adminLeads } from './functions/api/admin/leads';
import { verifyAuthCookie } from './functions/auth';

interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  ADMIN_TOKEN?: string;
  AUTH_SECRET?: string;
  [key: string]: unknown;
}

async function checkAdminAuth(request: Request, env: Env): Promise<boolean> {
  return verifyAuthCookie(request, env);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/leads/submit' && request.method === 'POST') {
      return submitLead({ request, env, ctx } as never);
    }

    if (url.pathname === '/api/admin/login' && request.method === 'POST') {
      return adminLogin({ request, env, ctx } as never);
    }

    if (url.pathname === '/api/admin/logout' && request.method === 'POST') {
      return adminLogout({ request, env, ctx } as never);
    }

    const adminRoutes = ['/api/leads/export', '/api/leads/status', '/api/admin/stats', '/api/admin/leads'];
    const isAdminRoute = adminRoutes.some(route => url.pathname.startsWith(route));
    if (isAdminRoute) {
      if (!(await checkAdminAuth(request, env))) {
        return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    if (url.pathname === '/api/leads/export' && request.method === 'GET') {
      return exportLeads({ request, env, ctx } as never);
    }

    if (url.pathname === '/api/admin/stats' && request.method === 'GET') {
      return adminStats({ request, env, ctx } as never);
    }

    if (url.pathname === '/api/admin/leads' && request.method === 'GET') {
      return adminLeads({ request, env, ctx } as never);
    }

    if (url.pathname.startsWith('/api/leads/') && url.pathname.endsWith('/status') && request.method === 'POST') {
      return updateLeadStatus({ request, env, ctx } as never);
    }

    return env.ASSETS.fetch(request);
  },
};