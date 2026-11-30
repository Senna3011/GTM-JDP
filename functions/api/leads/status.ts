interface Env {
  DB?: D1Database;
}

const VALID_STATUSES = [
  'new',
  'verified',
  'in_editorial',
  'sample_delivered',
  'call_booked',
  'closed_won',
  'rejected',
] as const;

type LeadStatus = (typeof VALID_STATUSES)[number];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathParts = url.pathname.split('/');
  const leadId = pathParts[pathParts.length - 2];

  if (!leadId) {
    return json(400, { success: false, error: 'Missing lead ID' });
  }

  let body: { status?: string };
  try {
    body = await request.json();
  } catch {
    return json(400, { success: false, error: 'Invalid JSON' });
  }

  const newStatus = body.status;
  if (!newStatus || !VALID_STATUSES.includes(newStatus as LeadStatus)) {
    return json(400, {
      success: false,
      error: 'Invalid status',
      valid_statuses: VALID_STATUSES,
    });
  }

  if (!env.DB) {
    return json(500, { success: false, error: 'Database not configured' });
  }

  const existing = await env.DB.prepare('SELECT id, status FROM gtm_leads WHERE id = ?')
    .bind(leadId)
    .first<{ id: string; status: string }>();

  if (!existing) {
    return json(404, { success: false, error: 'Lead not found' });
  }

  await env.DB.prepare(
    `UPDATE gtm_leads SET status = ?, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(newStatus, leadId)
    .run();

  return json(200, {
    success: true,
    lead_id: leadId,
    previous_status: existing.status,
    new_status: newStatus,
  });
};