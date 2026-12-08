interface Env {
  DB?: D1Database;
}

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX_REQUESTS = 10; // 10 requests per hour per IP

export async function checkRateLimit(ip: string, env: Env): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
  if (!env.DB) {
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS, resetTime: Date.now() + RATE_LIMIT_WINDOW_MS };
  }

  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  // Clean old entries and count current
  const { results } = await env.DB.prepare(
    `SELECT COUNT(*) as count FROM rate_limits WHERE ip = ? AND timestamp > ?`
  ).bind(ip, windowStart).all();

  const currentCount = results[0]?.count as number || 0;

  if (currentCount >= RATE_LIMIT_MAX_REQUESTS) {
    // Get oldest entry to calculate reset time
    const { results: oldest } = await env.DB.prepare(
      `SELECT timestamp FROM rate_limits WHERE ip = ? AND timestamp > ? ORDER BY timestamp ASC LIMIT 1`
    ).bind(ip, windowStart).all();

    const resetTime = oldest[0]?.timestamp as number || (now + RATE_LIMIT_WINDOW_MS);
    return { allowed: false, remaining: 0, resetTime };
  }

  // Insert new request
  await env.DB.prepare(
    `INSERT INTO rate_limits (ip, timestamp) VALUES (?, ?)`
  ).bind(ip, now).run();

  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - currentCount - 1, resetTime: now + RATE_LIMIT_WINDOW_MS };
}

export function rateLimitHeaders(remaining: number, resetTime: number): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(RATE_LIMIT_MAX_REQUESTS),
    'X-RateLimit-Remaining': String(Math.max(0, remaining)),
    'X-RateLimit-Reset': String(Math.ceil(resetTime / 1000)),
  };
}