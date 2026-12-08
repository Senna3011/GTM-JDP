import { verifyAuthCookie } from '../../../auth';

interface Env {
  DB?: D1Database;
  ADMIN_TOKEN?: string;
  AUTH_SECRET?: string;
}

interface LeadRow {
  id: string;
  created_at: string;
  updated_at: string;
  full_name: string;
  work_email: string;
  company_website: string;
  phone_number: string | null;
  solution_track: string;
  target_industry: string | null;
  monthly_lead_goal: number | null;
  crm_sync_status: string;
  turnstile_verified: number;
  status: string;
}

const VALID_SORT_COLUMNS = ['created_at', 'full_name', 'work_email', 'company_website', 'solution_track', 'target_industry', 'monthly_lead_goal', 'crm_sync_status'];
const VALID_STATUSES = ['PENDING', 'SYNCED', 'FAILED'];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  if (!(await verifyAuthCookie(request, env))) {
    return json(403, { success: false, error: 'Unauthorized' });
  }

  if (!env.DB) {
    return json(500, { success: false, error: 'Database not configured' });
  }

  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '25', 10)));
  const sort = VALID_SORT_COLUMNS.includes(url.searchParams.get('sort') || '') ? url.searchParams.get('sort')! : 'created_at';
  const order = (url.searchParams.get('order') || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const statusFilter = url.searchParams.get('status');
  const search = url.searchParams.get('search')?.trim();

  const offset = (page - 1) * limit;

  let whereClause = '';
  const params: (string | number)[] = [];

  if (statusFilter && VALID_STATUSES.includes(statusFilter)) {
    whereClause += ' WHERE crm_sync_status = ?';
    params.push(statusFilter);
  }

  if (search) {
    whereClause += whereClause ? ' AND' : ' WHERE';
    whereClause += ' (full_name LIKE ? OR work_email LIKE ? OR company_website LIKE ?)';
    const searchTerm = `%${search}%`;
    params.push(searchTerm, searchTerm, searchTerm);
  }

  const countQuery = `SELECT COUNT(*) as total FROM gtm_leads${whereClause}`;
  const { results: countResult } = await env.DB.prepare(countQuery).bind(...params).all();
  const total = countResult[0]?.total as number || 0;
  const totalPages = Math.ceil(total / limit);

  const selectQuery = `SELECT * FROM gtm_leads${whereClause} ORDER BY ${sort} ${order} LIMIT ? OFFSET ?`;
  params.push(limit, offset);

  const { results } = await env.DB.prepare(selectQuery).bind(...params).all();

  const leads = (results as LeadRow[]).map(row => ({
    ...row,
    status: row.crm_sync_status, // alias for UI
  }));

  return json(200, {
    success: true,
    leads,
    page,
    totalPages,
    total,
    limit,
  });
};