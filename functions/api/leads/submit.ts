interface Env {
  ENVIRONMENT?: string;
  TURNSTILE_SECRET_KEY?: string;
  DB?: D1Database;
  CRM_WEBHOOK_URL?: string;
}

interface LeadPayload {
  full_name?: string;
  work_email?: string;
  company_website?: string;
  phone_number?: string;
  solution_track?: string;
  target_industry?: string;
  monthly_lead_goal?: number;
  turnstile_token?: string;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const FREE_EMAIL_DOMAINS = new Set(['gmail.com','yahoo.com','hotmail.com','outlook.com','aol.com','icloud.com','protonmail.com']);

const normalizeWebsite = (url: string) =>
  url.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env, ctx } = context;

  let payload: LeadPayload;
  try { payload = await request.json(); }
  catch { return json(400, { success: false, error_code: 'VALIDATION_ERROR', fields: { body: 'Invalid JSON' } }); }

  const fields: Record<string, string> = {};
  if (!payload.full_name?.trim()) fields.full_name = 'Name is required.';
  if (!payload.work_email?.trim()) fields.work_email = 'Email is required.';
  if (!payload.company_website?.trim()) fields.company_website = 'Website is required.';
  if (!payload.solution_track?.trim()) fields.solution_track = 'Solution track is required.';
  if (!payload.turnstile_token?.trim()) fields.turnstile_token = 'Turnstile token is required.';
  if (Object.keys(fields).length) return json(400, { success: false, error_code: 'VALIDATION_ERROR', fields });

  if (env.TURNSTILE_SECRET_KEY) {
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET_KEY);
    form.append('response', payload.turnstile_token as string);
    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const verifyData: { success: boolean } = await verifyRes.json();
    if (!verifyData.success) return json(400, { success: false, error_code: 'TURNSTILE_FAILED', message: 'Bot verification failed.' });
  }

  const email = payload.work_email.trim().toLowerCase();
  const emailDomain = email.split('@')[1] || '';
  if (FREE_EMAIL_DOMAINS.has(emailDomain)) {
    return json(400, { success: false, error_code: 'VALIDATION_ERROR', fields: { work_email: 'Please use a business email address.' } });
  }
  const website = normalizeWebsite(payload.company_website);
  const track = payload.solution_track.trim();

  if (env.DB) {
    const existing = await env.DB.prepare(
      `SELECT id FROM gtm_leads WHERE work_email = ? AND company_website = ? AND created_at >= datetime('now', '-30 days') LIMIT 1`
    ).bind(email, website).first();
    if (existing) return json(409, { success: false, error_code: 'DUPLICATE_LEAD_30D', message: 'A submission for this email/website was already made within the last 30 days.' });
  }

  const leadId = crypto.randomUUID();
  if (env.DB) {
    await env.DB.prepare(
      `INSERT INTO gtm_leads (id, full_name, work_email, company_website, phone_number, solution_track, target_industry, monthly_lead_goal, crm_sync_status, turnstile_verified)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 1)`
    ).bind(
      leadId, payload.full_name.trim(), email, website, payload.phone_number?.trim() || null, track,
      payload.target_industry?.trim() || null, payload.monthly_lead_goal || null
    ).run();
  }

  if (env.CRM_WEBHOOK_URL) {
    const webhookPayload = {
      event: 'gtm.lead.created',
      timestamp: new Date().toISOString(),
      data: {
        lead_id: leadId,
        name: payload.full_name.trim(),
        email,
        website,
        phone: payload.phone_number?.trim() || null,
        track,
        target_icp: { industry: payload.target_industry?.trim() || null, monthly_goal: payload.monthly_lead_goal || null }
      }
    };
    ctx.waitUntil(
      fetch(env.CRM_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(webhookPayload) })
        .then(async (r) => {
          if (env.DB) {
            await env.DB.prepare(`UPDATE gtm_leads SET crm_sync_status = ? WHERE id = ?`).bind(r.ok ? 'SYNCED' : 'FAILED', leadId).run();
          }
        })
        .catch(async () => {
          if (env.DB) await env.DB.prepare(`UPDATE gtm_leads SET crm_sync_status = 'FAILED' WHERE id = ?`).bind(leadId).run();
        })
    );
  }

  return json(201, { success: true, lead_id: leadId, message: 'Submission received. Our team will reach out shortly.' });
};
