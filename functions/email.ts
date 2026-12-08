interface Env {
  EMAIL_FROM?: string;
  EMAIL_DOMAIN?: string;
}

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(env: Env, options: EmailOptions): Promise<{ success: boolean; error?: string }> {
  const from = env.EMAIL_FROM || `noreply@${env.EMAIL_DOMAIN || 'localhost'}`;

  try {
    const message = new EmailMessage(from, options.to, {
      subject: options.subject,
      html: options.html,
      text: options.text || options.html.replace(/<[^>]*>/g, ''),
    });

    await message.send();
    return { success: true };
  } catch (error) {
    console.error('Email send failed:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

export function leadConfirmationEmail(name: string, leadId: string): { subject: string; html: string; text: string } {
  const subject = 'Your Free Sample Article Request — Confirmed';
  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background:#090D16;font-family:Figtree,system-ui,sans-serif;color:#FFFFFF;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 20px;">
    <tr>
      <td style="background:#111827;border:1px solid rgba(255,255,255,0.12);border-radius:16px;padding:40px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="text-align:center;padding-bottom:24px;border-bottom:1px solid rgba(255,255,255,0.12);">
              <div style="display:inline-block;background:#84CC16;color:#090D16;padding:12px 24px;border-radius:999px;font-weight:800;font-size:18px;">JETDIGITALPRO</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 0;">
              <h1 style="margin:0 0 16px;font-size:28px;font-weight:800;line-height:1.3;">Request Confirmed, ${escapeHtml(name)}</h1>
              <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:rgba(255,255,255,0.8);">
                We've received your request for a free custom GEO + SEO sample article. Our editorial team will deliver your publish-ready draft within <strong>2–3 business days</strong>.
              </p>
              <div style="background:#1E293B;border-radius:12px;padding:24px;margin:24px 0;border:1px solid rgba(255,255,255,0.08);">
                <p style="margin:0 0 8px;font-size:14px;color:rgba(255,255,255,0.6);">Reference ID</p>
                <p style="margin:0;font-family:monospace;font-size:14px;color:#84CC16;">${leadId}</p>
              </div>
              <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:rgba(255,255,255,0.6);">
                While you wait, you can book a 15-minute strategy call to discuss how we can scale your content pipeline.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#84CC16;border-radius:8px;">
                    <a href="https://cal.com/jetdigitalpro/strategy-brief" target="_blank" style="display:inline-block;padding:14px 28px;color:#090D16;font-weight:700;font-size:16px;text-decoration:none;border-radius:8px;">Book Strategy Call</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding-top:24px;border-top:1px solid rgba(255,255,255,0.12);text-align:center;">
              <p style="margin:0;font-size:12px;color:rgba(255,255,255,0.4);">© ${new Date().getFullYear()} JetDigitalPro. All rights reserved.</p>
              <p style="margin:8px 0 0;font-size:12px;color:rgba(255,255,255,0.4);">Protected by Strict NDA · No credit card required</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  const text = `Request Confirmed, ${name}

We've received your request for a free custom GEO + SEO sample article. Our editorial team will deliver your publish-ready draft within 2-3 business days.

Reference ID: ${leadId}

Book a strategy call: https://cal.com/jetdigitalpro/strategy-brief

© ${new Date().getFullYear()} JetDigitalPro. All rights reserved.`;

  return { subject, html, text };
}

function escapeHtml(str: string): string {
  return str.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}