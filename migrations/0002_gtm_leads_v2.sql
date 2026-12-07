-- v2.0: B2B Lead Generation & Outbound GTM Platform
CREATE TABLE IF NOT EXISTS gtm_leads (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    full_name TEXT NOT NULL,
    work_email TEXT NOT NULL,
    company_website TEXT NOT NULL,
    phone_number TEXT,
    solution_track TEXT NOT NULL CHECK (solution_track IN ('SELF_SERVE_APP','MANAGED_SERVICE','HYBRID')),
    target_industry TEXT,
    monthly_lead_goal INTEGER,
    crm_sync_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (crm_sync_status IN ('PENDING','SYNCED','FAILED')),
    turnstile_verified INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_gtm_leads_email_website ON gtm_leads (work_email, company_website, created_at);
CREATE INDEX IF NOT EXISTS idx_gtm_leads_sync ON gtm_leads (crm_sync_status);

CREATE TABLE IF NOT EXISTS tam_simulations (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    selected_industry TEXT NOT NULL,
    target_role TEXT NOT NULL,
    target_region TEXT NOT NULL,
    estimated_leads_count INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tam_simulations_industry ON tam_simulations (selected_industry);
