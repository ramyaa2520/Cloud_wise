-- PostgreSQL Schema for CloudWise AI (cloud_optimizer)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 7.1 User Management & RBAC
CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    workspace TEXT NOT NULL DEFAULT 'Acme Corporation',
    password_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

-- 7.2 Cloud Management
CREATE TABLE IF NOT EXISTS cloud_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cloud_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES cloud_providers(id),
    account_name TEXT NOT NULL,
    external_account_id TEXT NOT NULL,
    default_region TEXT NOT NULL DEFAULT 'ap-south-1',
    mode TEXT NOT NULL DEFAULT 'DEMO_MODE',
    status TEXT NOT NULL DEFAULT 'connected',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider_id, external_account_id)
);

CREATE TABLE IF NOT EXISTS cloud_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES cloud_accounts(id),
    resource_uid TEXT NOT NULL,
    name TEXT NOT NULL,
    service TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    region TEXT NOT NULL DEFAULT 'ap-south-1',
    environment TEXT NOT NULL,
    state TEXT NOT NULL,
    capacity_gb INTEGER,
    nominal_monthly_usd NUMERIC(12, 2) NOT NULL CHECK (nominal_monthly_usd >= 0),
    unattached_days INTEGER NOT NULL DEFAULT 0 CHECK (unattached_days >= 0),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, resource_uid)
);

CREATE INDEX IF NOT EXISTS idx_cloud_resources_service ON cloud_resources(service);
CREATE INDEX IF NOT EXISTS idx_cloud_resources_env ON cloud_resources(environment);

-- 7.3 Monitoring
CREATE TABLE IF NOT EXISTS resource_metrics (
    day DATE NOT NULL,
    resource_id UUID NOT NULL REFERENCES cloud_resources(id) ON DELETE RESTRICT,
    cpu_pct NUMERIC(5, 2) CHECK (cpu_pct BETWEEN 0 AND 100),
    memory_pct NUMERIC(5, 2) CHECK (memory_pct BETWEEN 0 AND 100),
    network_mb NUMERIC(12, 2) CHECK (network_mb >= 0),
    storage_used_gb NUMERIC(12, 2),
    PRIMARY KEY (day, resource_id)
);

CREATE INDEX IF NOT EXISTS idx_resource_metrics_day ON resource_metrics(day);

-- 7.4 Billing & Budgets
CREATE TABLE IF NOT EXISTS billing_records (
    day DATE NOT NULL,
    resource_id UUID NOT NULL REFERENCES cloud_resources(id) ON DELETE RESTRICT,
    base_usd NUMERIC(12, 4) NOT NULL,
    usage_usd NUMERIC(12, 4) NOT NULL,
    cost_usd NUMERIC(12, 4) NOT NULL CHECK (cost_usd >= 0),
    PRIMARY KEY (day, resource_id)
);

CREATE INDEX IF NOT EXISTS idx_billing_records_day ON billing_records(day);

CREATE TABLE IF NOT EXISTS cloud_budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES cloud_accounts(id),
    name TEXT NOT NULL,
    monthly_limit_usd NUMERIC(12, 2) NOT NULL,
    alert_threshold_pct NUMERIC(5, 2) NOT NULL DEFAULT 80.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7.5 Agent Management
CREATE TABLE IF NOT EXISTS agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ready'
);

CREATE TABLE IF NOT EXISTS agent_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID NOT NULL REFERENCES agents(id),
    status TEXT NOT NULL,
    summary TEXT,
    output JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS agent_execution_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES agent_tasks(id) ON DELETE CASCADE,
    level TEXT NOT NULL DEFAULT 'INFO',
    message TEXT NOT NULL,
    logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7.6 Analysis (Anomalies, Forecasts, Recommendations)
CREATE TABLE IF NOT EXISTS anomalies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    resource_id UUID REFERENCES cloud_resources(id),
    detected_day DATE NOT NULL,
    service TEXT NOT NULL,
    title TEXT NOT NULL,
    explanation TEXT NOT NULL,
    observed_value NUMERIC(12, 2) NOT NULL,
    expected_value NUMERIC(12, 2) NOT NULL,
    deviation_pct NUMERIC(8, 2) NOT NULL,
    severity TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cost_forecasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES cloud_accounts(id),
    horizon_days INTEGER NOT NULL,
    model_name TEXT NOT NULL,
    predicted_usd NUMERIC(12, 2) NOT NULL,
    confidence_pct NUMERIC(5, 2) NOT NULL,
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS optimization_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    resource_id UUID NOT NULL REFERENCES cloud_resources(id),
    issue TEXT NOT NULL,
    recommended_action TEXT NOT NULL,
    current_config TEXT NOT NULL,
    proposed_config TEXT NOT NULL,
    current_monthly_usd NUMERIC(12, 2) NOT NULL,
    proposed_monthly_usd NUMERIC(12, 2) NOT NULL,
    estimated_savings_usd NUMERIC(12, 2) NOT NULL,
    priority TEXT NOT NULL,
    risk_level TEXT NOT NULL,
    confidence_pct INTEGER NOT NULL,
    supporting_evidence TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7.7 Approval & Execution
CREATE TABLE IF NOT EXISTS approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recommendation_id UUID NOT NULL UNIQUE REFERENCES optimization_recommendations(id),
    requested_by UUID REFERENCES users(id),
    reviewed_by UUID REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'Pending',
    decision_note TEXT,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approval_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    approval_request_id UUID NOT NULL REFERENCES approval_requests(id),
    actor_id UUID REFERENCES users(id),
    decision TEXT NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS optimization_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recommendation_id UUID NOT NULL REFERENCES optimization_recommendations(id),
    executed_by UUID REFERENCES users(id),
    status TEXT NOT NULL,
    result JSONB NOT NULL DEFAULT '{}'::jsonb,
    executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7.8 Platform Management
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
