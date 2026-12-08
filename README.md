# GTM-JDP — B2B Lead Generation & Outbound GTM Platform

Hybrid platform: **GTM App (Self-Serve)** + **GTM Managed Service (Done-For-You)**. Built with Astro + Cloudflare Workers/Pages + D1/Supabase.

## Quick Start
```bash
npm install
npm run dev          # http://localhost:4321
npm run build        # output: dist/
npx wrangler pages dev dist   # Cloudflare preview
```

## Environment Variables
See `.dev.vars.example`. Required: `TURNSTILE_SECRET_KEY`, `DB` (D1 binding), `CRM_WEBHOOK_URL`, `ADMIN_TOKEN`.

## Deploy
Cloudflare Pages: build command `npm run build`, output dir `dist`, branch `main`.

## Docs
- `DESIGN.md` — design system
- `ARSITEKTUR.md` — architecture & API
- `to-do.md` — phased task checklist
- `docs/PRD_v2.0.md` — product requirements
