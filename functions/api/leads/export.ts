interface Env {
  DB?: D1Database;
}

function escapeCsv(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const url = new URL(request.url);
  const statusFilter = url.searchParams.get('status');
  const limit = parseInt(url.searchParams.get('limit') || '1000', 10);
  const offset = parseInt(url.searchParams.get('offset') || '0', 10);

  if (!env.DB) {
    return new Response(JSON.stringify({ success: false, error: 'Database not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let query = 'SELECT * FROM gtm_leads';
  const params: (string | number)[] = [];

  if (statusFilter) {
    query += ' WHERE status = ?';
    params.push(statusFilter);
  }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const { results } = await env.DB.prepare(query).bind(...params).all();

  const headers = [
    'id',
    'created_at',
    'updated_at',
    'full_name',
    'work_email',
    'company_name',
    'domain_url',
    'icp_segment',
    'market_region',
    'lead_magnet_type',
    'target_niche',
    'target_keyword',
    'monthly_volume_estimate',
    'notes',
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'referrer_url',
    'status',
    'turnstile_verified',
  ];

  const rows = [headers.join(',')];
  for (const row of results) {
    rows.push(headers.map((h) => escapeCsv(row[h as keyof typeof row])).join(','));
  }

  const csv = rows.join('\n');

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="gtm_leads_${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
};