import { verifyAuthCookie } from '../../../auth';

interface Env {
  DB?: D1Database;
  ADMIN_TOKEN?: string;
  AUTH_SECRET?: string;
}

const json = (status: number, body: unknown, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  if (!(await verifyAuthCookie(request, env))) {
    return json(403, { success: false, error: 'Unauthorized' });
  }

  if (!env.DB) {
    return json(500, { success: false, error: 'Database not configured' });
  }

  try {
    const [total, week, pending, synced, failed] = await Promise.all([
      env.DB.prepare('SELECT COUNT(*) as count FROM gtm_leads').first<{ count: number }>(),
      env.DB.prepare(`SELECT COUNT(*) as count FROM gtm_leads WHERE created_at >= datetime('now', '-7 days')`).first<{ count: number }>(),
      env.DB.prepare(`SELECT COUNT(*) as count FROM gtm_leads WHERE crm_sync_status = 'PENDING'`).first<{ count: number }>(),
      env.DB.prepare(`SELECT COUNT(*) as count FROM gtm_leads WHERE crm_sync_status = 'SYNCED'`).first<{ count: number }>(),
      env.DB.prepare(`SELECT COUNT(*) as count FROM gtm_leads WHERE crm_sync_status = 'FAILED'`).first<{ count: number }>(),
    ]);

    return json(200, {
      success: true,
      stats: {
        total: total?.count || 0,
        week: week?.count || 0,
        pending: pending?.count || 0,
        synced: synced?.count || 0,
        failed: failed?.count || 0,
      },
    });
  } catch (e) {
    return json(500, { success: false, error: 'Failed to fetch stats' });
  }
};