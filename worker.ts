import { onRequestPost } from './functions/api/leads/submit';

interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  [key: string]: unknown;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/leads/submit' && request.method === 'POST') {
      return onRequestPost({ request, env, ctx } as never);
    }

    return env.ASSETS.fetch(request);
  },
};