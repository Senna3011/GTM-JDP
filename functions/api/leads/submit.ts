import { checkRateLimit, rateLimitHeaders } from '../../rate-limit';
import { sendEmail, leadConfirmationEmail } from '../../email';

interface Env {
  ENVIRONMENT?: string;
  TURNSTILE_SECRET_KEY?: string;
  DB?: D1Database;
  CRM_WEBHOOK_URL?: string;
  EMAIL_FROM?: string;
  EMAIL_DOMAIN?: string;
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
  // Legacy form fields (for backward compatibility)
  company_name?: string;
  domain_url?: string;
  icp_segment?: string;
  market_region?: string;
  lead_magnet_type?: string;
  target_niche?: string;
  target_keyword?: string;
  attribution?: Record<string, string | null>;
}

const json = (status: number, body: unknown, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

const FREE_EMAIL_DOMAINS = new Set(['gmail.com','yahoo.com','hotmail.com','outlook.com','aol.com','icloud.com','protonmail.com']);

const normalizeWebsite = (url: string) =>
  url.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();

// Map legacy form fields to new schema
function mapLegacyPayload(payload: LeadPayload): LeadPayload {
  const mapped: LeadPayload = { ...payload };

  // company_website from domain_url
  if (!mapped.company_website && mapped.domain_url) {
    mapped.company_website = normalizeWebsite(mapped.domain_url);
  }

  // solution_track from icp_segment + market_region
  if (!mapped.solution_track) {
    const segment = mapped.icp_segment;
    const region = mapped.market_region;
    if (segment === 'agency_whitelabel') mapped.solution_track = 'MANAGED_SERVICE';
    else if (segment === 'saas_b2b' || segment === 'ecommerce_niche') mapped.solution_track = 'SELF_SERVE_APP';
    else mapped.solution_track = 'HYBRID';
  }

  // target_industry from target_niche
  if (!mapped.target_industry && mapped.target_niche) {
    mapped.target_industry = mapped.target_niche;
  }

  // monthly_lead_goal - default based on segment
  if (!mapped.monthly_lead_goal && mapped.icp_segment) {
    const defaults: Record<string, number> = {
      saas_b2b: 50,
      agency_whitelabel: 100,
      ecommerce_niche: 30,
      umkm_local: 20,
    };
    mapped.monthly_lead_goal = defaults[mapped.icp_segment] || 50;
  }

  return mapped;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env, ctx } = context;

  // Rate limiting
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  const rateLimit = await checkRateLimit(ip, env);
  const rlHeaders = rateLimitHeaders(rateLimit.remaining, rateLimit.resetTime);

  if (!rateLimit.allowed) {
    return json(429, {
      success: false,
      error_code: 'RATE_LIMITED',
      message: 'Too many requests. Please try again later.',
      retry_after: Math.ceil((rateLimit.resetTime - Date.now()) / 1000),
    }, rlHeaders);
  }

  let payload: LeadPayload;
  try { payload = await request.json(); }
  catch { return json(400, { success: false, error_code: 'VALIDATION_ERROR', fields: { body: 'Invalid JSON' } }, rlHeaders); }

  // Map legacy fields
  payload = mapLegacyPayload(payload);

  const fields: Record<string, string> = {};
  if (!payload.full_name?.trim()) fields.full_name = 'Name is required.';
  if (!payload.work_email?.trim()) fields.work_email = 'Email is required.';
  if (!payload.company_website?.trim()) fields.company_website = 'Website is required.';
  if (!payload.solution_track?.trim()) fields.solution_track = 'Solution track is required.';
  if (!payload.turnstile_token?.trim()) fields.turnstile_token = 'Turnstile token is required.';
  if (Object.keys(fields).length) return json(400, { success: false, error_code: 'VALIDATION_ERROR', fields }, rlHeaders);

  if (env.TURNSTILE_SECRET_KEY) {
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET_KEY);
    form.append('response', payload.turnstile_token as string);
    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const verifyData: { success: boolean } = await verifyRes.json();
    if (!verifyData.success) return json(400, { success: false, error_code: 'TURNSTILE_FAILED', message: 'Bot verification failed.' }, rlHeaders);
  }

  const email = payload.work_email.trim().toLowerCase();
  const emailDomain = email.split('@')[1] || '';
  if (FREE_EMAIL_DOMAINS.has(emailDomain)) {
    return json(400, { success: false, error_code: 'VALIDATION_ERROR', fields: { work_email: 'Please use a business email address.' } }, rlHeaders);
  }
  const website = normalizeWebsite(payload.company_website);
  const track = payload.solution_track.trim();

  // Validate solution_track enum
  const validTracks = ['SELF_SERVE_APP', 'MANAGED_SERVICE', 'HYBRID'];
  if (!validTracks.includes(track)) {
    return json(400, { success: false, error_code: 'VALIDATION_ERROR', fields: { solution_track: 'Invalid solution track.' } }, rlHeaders);
  }

  if (env.DB) {
    const existing = await env.DB.prepare(
      `SELECT id FROM gtm_leads WHERE work_email = ? AND company_website = ? AND created_at >= datetime('now', '-30 days') LIMIT 1`
    ).bind(email, website).first();
    if (existing) return json(409, { success: false, error_code: 'DUPLICATE_LEAD_30D', message: 'A submission for this email/website was already made within the last 30 days.' }, rlHeaders);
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

  // Async operations: CRM webhook + confirmation email
  ctx.waitUntil(
    Promise.allSettled([
      // CRM webhook
      (async () => {
        if (!env.CRM_WEBHOOK_URL) return;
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
        try {
          const r = await fetch(env.CRM_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(webhookPayload) });
          if (env.DB) {
            await env.DB.prepare(`UPDATE gtm_leads SET crm_sync_status = ? WHERE id = ?`).bind(r.ok ? 'SYNCED' : 'FAILED', leadId).run();
          }
        } catch {
          if (env.DB) await env.DB.prepare(`UPDATE gtm_leads SET crm_sync_status = 'FAILED' WHERE id = ?`).bind(leadId).run();
        }
      })(),
      // Confirmation email
      (async () => {
        if (!env.EMAIL_FROM && !env.EMAIL_DOMAIN) return;
        const { subject, html, text } = leadConfirmationEmail(payload.full_name.trim(), leadId);
        await sendEmail(env, { to: email, subject, html, text });
      })(),
    ])
  );

  return json(201, { success: true, lead_id: leadId, message: 'Submission received. Our team will reach out shortly.' }, rlHeaders);
};