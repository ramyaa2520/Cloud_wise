import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const { Client } = require(path.join(ROOT_DIR, '.local', 'node_modules', 'pg'));

const ENV_PATH = path.join(__dirname, '.env');
const SCHEMA_PATH = path.join(__dirname, 'app', 'database', 'pg_cloud_optimizer_schema.sql');
const DATASETS_DIR = path.join(ROOT_DIR, 'datasets', 'synthetic');

function readDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envText = fs.readFileSync(ENV_PATH, 'utf8');
  const match = envText.match(/^DATABASE_URL=(.+)$/m);
  if (!match) throw new Error('DATABASE_URL not found in backend/.env');
  return match[1].trim();
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function parseCsv(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  const lines = raw.split(/\r?\n/);
  const headers = lines[0].split(',');
  return lines.slice(1).filter(Boolean).map((line) => {
    const cols = line.split(',');
    const row = {};
    headers.forEach((h, i) => {
      row[h.trim()] = (cols[i] ?? '').trim();
    });
    return row;
  });
}

async function main() {
  const baseUrl = readDatabaseUrl();
  const url = new URL(baseUrl);
  const targetDb = 'cloud_optimizer';

  // 1. Ensure cloud_optimizer database exists
  const adminUrl = new URL(baseUrl);
  adminUrl.pathname = '/postgres';
  const adminClient = new Client({ connectionString: adminUrl.toString() });
  await adminClient.connect();
  const dbExists = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [targetDb]);
  if (dbExists.rowCount === 0) {
    await adminClient.query(`CREATE DATABASE ${targetDb}`);
    console.log(`Created PostgreSQL database "${targetDb}".`);
  } else {
    console.log(`PostgreSQL database "${targetDb}" already exists.`);
  }
  await adminClient.end();

  // 2. Connect to cloud_optimizer and apply schema
  url.pathname = `/${targetDb}`;
  const client = new Client({ connectionString: url.toString() });
  await client.connect();

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  await client.query(schemaSql);
  console.log('Applied cloud_optimizer PostgreSQL schema.');

  // 3. Seed roles & default demo user
  const roles = [
    ['Admin', 'Full platform administration'],
    ['Cloud Administrator', 'Manage cloud accounts, approvals, and execution'],
    ['DevOps Engineer', 'Inspect infrastructure and execute approved optimizations'],
    ['Finance Analyst', 'Analyze cloud billing, budgets, and forecasts'],
    ['Viewer', 'Read-only access to dashboards and reports']
  ];
  for (const [name, desc] of roles) {
    await client.query(
      `INSERT INTO roles (name, description) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING`,
      [name, desc]
    );
  }

  const existingUser = await client.query('SELECT id FROM users WHERE email = $1', ['alex.smith@acme-cloud.io']);
  let demoUserId;
  if (existingUser.rowCount === 0) {
    const ins = await client.query(
      `INSERT INTO users (name, email, workspace, password_hash) VALUES ($1, $2, $3, $4) RETURNING id`,
      ['Alex Smith', 'alex.smith@acme-cloud.io', 'Acme Corporation', hashPassword('demo1234')]
    );
    demoUserId = ins.rows[0].id;
    const roleRow = await client.query('SELECT id FROM roles WHERE name = $1', ['Cloud Administrator']);
    await client.query('INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
      demoUserId,
      roleRow.rows[0].id
    ]);
  } else {
    demoUserId = existingUser.rows[0].id;
  }

  // 4. Seed cloud providers & demo account
  for (const [code, name] of [
    ['aws', 'Amazon Web Services'],
    ['azure', 'Microsoft Azure'],
    ['gcp', 'Google Cloud Platform']
  ]) {
    await client.query(`INSERT INTO cloud_providers (code, name) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING`, [
      code,
      name
    ]);
  }
  const awsProvider = (await client.query(`SELECT id FROM cloud_providers WHERE code = 'aws'`)).rows[0].id;

  let accountRow = await client.query(
    `SELECT id FROM cloud_accounts WHERE provider_id = $1 AND external_account_id = $2`,
    [awsProvider, 'acme-demo-104829']
  );
  let accountId;
  if (accountRow.rowCount === 0) {
    const insAcc = await client.query(
      `INSERT INTO cloud_accounts (provider_id, account_name, external_account_id, default_region, mode, status)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [awsProvider, 'Acme Production AWS', 'acme-demo-104829', 'ap-south-1', 'DEMO_MODE', 'connected']
    );
    accountId = insAcc.rows[0].id;
    await client.query(
      `INSERT INTO cloud_budgets (account_id, name, monthly_limit_usd, alert_threshold_pct)
       VALUES ($1, $2, $3, $4)`,
      [accountId, 'Monthly Cloud Budget', 5000.0, 85.0]
    );
  } else {
    accountId = accountRow.rows[0].id;
  }

  // 5. Seed LangGraph agents (7 PRD agents)
  const agentDefs = [
    ['coordinator', 'Coordinator Agent', 'Orchestrates multi-agent workflow and consolidates prioritized findings', 'ready'],
    ['billing', 'Billing Agent', 'Analyzes cloud expenditure, service totals, and daily trends', 'completed'],
    ['monitoring', 'Resource Monitoring Agent', 'Evaluates CPU, memory, network, and storage utilization', 'completed'],
    ['anomaly', 'Anomaly Detection Agent', 'Detects unusual spend spikes and CPU anomalies via Isolation Forest', 'completed'],
    ['forecasting', 'Cost Forecasting Agent', 'Projects 7-day, 30-day, and 90-day expenditure from history', 'completed'],
    ['optimization', 'Optimization Agent', 'Generates rightsizing, scheduling, and storage recommendations', 'ready'],
    ['execution', 'Execution Agent', 'Validates and executes administrator-approved infrastructure actions', 'ready']
  ];
  for (const [code, name, description, status] of agentDefs) {
    await client.query(
      `INSERT INTO agents (code, name, description, status) VALUES ($1, $2, $3, $4)
       ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description`,
      [code, name, description, status]
    );
  }

  // 6. Seed resources, metrics, billing, anomalies, recommendations if empty
  const resCount = Number((await client.query('SELECT COUNT(*) AS c FROM cloud_resources')).rows[0].c);
  if (resCount === 0) {
    console.log('Importing synthetic cloud resources, metrics, and billing into PostgreSQL...');
    const resources = parseCsv(path.join(DATASETS_DIR, 'resources.csv'));
    const metrics = parseCsv(path.join(DATASETS_DIR, 'resource_metrics.csv'));
    const billing = parseCsv(path.join(DATASETS_DIR, 'billing_records.csv'));
    const findings = parseCsv(path.join(DATASETS_DIR, 'expected_findings.csv'));
    const spikes = parseCsv(path.join(DATASETS_DIR, 'expected_spikes.csv'));

    await client.query('BEGIN');
    try {
      const uidToUuid = {};
      const resByUid = {};
      for (const r of resources) {
        const ins = await client.query(
          `INSERT INTO cloud_resources
            (account_id, resource_uid, name, service, resource_type, region, environment, state, capacity_gb, nominal_monthly_usd, unattached_days)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           RETURNING id`,
          [
            accountId,
            r.resource_id,
            `${r.service.toLowerCase()}-${r.resource_id}`,
            r.service,
            r.resource_type,
            r.environment === 'prod' ? 'ap-south-1' : 'ap-southeast-1',
            r.environment,
            r.state,
            r.capacity_gb ? Number(r.capacity_gb) : null,
            Number(r.nominal_monthly_usd),
            r.unattached_days ? Number(r.unattached_days) : 0
          ]
        );
        uidToUuid[r.resource_id] = ins.rows[0].id;
        resByUid[r.resource_id] = r;
      }

      // Batch insert metrics (chunks of 500)
      for (let i = 0; i < metrics.length; i += 500) {
        const chunk = metrics.slice(i, i + 500);
        const values = [];
        const params = [];
        chunk.forEach((m, idx) => {
          const base = idx * 6;
          values.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6})`);
          params.push(
            m.day,
            uidToUuid[m.resource_id],
            m.cpu_pct !== '' ? Number(m.cpu_pct) : null,
            m.memory_pct !== '' ? Number(m.memory_pct) : null,
            m.network_mb !== '' ? Number(m.network_mb) : null,
            m.storage_used_gb !== '' ? Number(m.storage_used_gb) : null
          );
        });
        await client.query(
          `INSERT INTO resource_metrics (day, resource_id, cpu_pct, memory_pct, network_mb, storage_used_gb) VALUES ${values.join(',')}`,
          params
        );
      }

      // Batch insert billing (chunks of 500)
      for (let i = 0; i < billing.length; i += 500) {
        const chunk = billing.slice(i, i + 500);
        const values = [];
        const params = [];
        chunk.forEach((b, idx) => {
          const base = idx * 5;
          values.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`);
          params.push(b.day, uidToUuid[b.resource_id], Number(b.base_usd), Number(b.usage_usd), Number(b.cost_usd));
        });
        await client.query(
          `INSERT INTO billing_records (day, resource_id, base_usd, usage_usd, cost_usd) VALUES ${values.join(',')}`,
          params
        );
      }

      // Seed anomalies
      for (const s of spikes) {
        const dayCostRes = await client.query(
          `SELECT COALESCE(SUM(b.cost_usd), 0)::numeric(12,2) AS total
           FROM billing_records b
           JOIN cloud_resources r ON r.id = b.resource_id
           WHERE b.day = $1 AND r.service = $2`,
          [s.day, s.service]
        );
        const observed = Number(dayCostRes.rows[0].total || 120);
        const expected = Number((observed * 0.35).toFixed(2));
        const devPct = Number((((observed - expected) / Math.max(expected, 1)) * 100).toFixed(1));
        await client.query(
          `INSERT INTO anomalies (detected_day, service, title, explanation, observed_value, expected_value, deviation_pct, severity)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            s.day,
            s.service,
            `Unexpected ${s.service} spend spike`,
            `${s.service} daily cost jumped to $${observed.toFixed(2)} on ${s.day} (+${devPct}% above baseline).`,
            observed,
            expected,
            devPct,
            'red'
          ]
        );
      }

      // Seed recommendations & approval requests
      let recNum = 880;
      for (const f of findings) {
        const r = resByUid[f.resource_id];
        if (!r || f.issue === 'high_cpu') {
          if (f.issue === 'high_cpu') {
            await client.query(
              `INSERT INTO anomalies (resource_id, detected_day, service, title, explanation, observed_value, expected_value, deviation_pct, severity)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
              [
                uidToUuid[f.resource_id],
                '2026-12-18',
                r.service,
                `Sustained high CPU on ${f.resource_id}`,
                `Resource ${f.resource_id} exceeded 85% CPU utilization threshold across recent observations.`,
                91.4,
                45.0,
                103.1,
                'amber'
              ]
            );
          }
          continue;
        }
        recNum += 1;
        const monthlyUsd = Number(r.nominal_monthly_usd);
        let action = `Review ${r.resource_type}`;
        let proposed = r.resource_type;
        let savingsUsd = monthlyUsd;
        let evidence = '';
        let risk = r.environment === 'prod' ? 'Medium' : 'Low';
        let priority = monthlyUsd >= 100 ? 'High' : 'Medium';
        let confidence = 90;

        if (f.issue === 'idle') {
          action = `Stop or schedule idle ${r.resource_type} (${r.environment})`;
          proposed = 'Stopped / Off-hours schedule';
          savingsUsd = monthlyUsd;
          confidence = 94;
          evidence = `7-day average CPU < 5% with near-zero network I/O in ${r.environment}.`;
        } else if (f.issue === 'oversized') {
          action = `Rightsize ${r.resource_type} to one tier smaller`;
          proposed = r.resource_type.includes('xlarge') ? r.resource_type.replace('xlarge', 'large') : 't3.small';
          savingsUsd = Number((monthlyUsd * 0.5).toFixed(2));
          confidence = 89;
          evidence = `7-day average CPU < 15% and memory < 25% indicates over-provisioning.`;
        } else if (f.issue === 'unused_storage') {
          action = `Snapshot and delete unattached ${r.capacity_gb || 500}GB EBS volume`;
          proposed = 'EBS Snapshot Archive';
          savingsUsd = monthlyUsd;
          risk = 'Low';
          priority = 'High';
          confidence = 97;
          evidence = `Volume unattached for ${r.unattached_days || 45} days.`;
        }

        const recIns = await client.query(
          `INSERT INTO optimization_recommendations
            (code, resource_id, issue, recommended_action, current_config, proposed_config,
             current_monthly_usd, proposed_monthly_usd, estimated_savings_usd, priority, risk_level,
             confidence_pct, supporting_evidence, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'Pending')
           RETURNING id`,
          [
            `REC-${recNum}`,
            uidToUuid[f.resource_id],
            f.issue,
            action,
            r.resource_type,
            proposed,
            monthlyUsd,
            Number((monthlyUsd - savingsUsd).toFixed(2)),
            savingsUsd,
            priority,
            risk,
            confidence,
            evidence
          ]
        );

        await client.query(
          `INSERT INTO approval_requests (recommendation_id, requested_by, status) VALUES ($1, $2, 'Pending')`,
          [recIns.rows[0].id, demoUserId]
        );
      }

      // Seed forecasts
      for (const [days, pred] of [
        [7, 1265.0],
        [30, 5680.0],
        [90, 17420.0]
      ]) {
        await client.query(
          `INSERT INTO cost_forecasts (account_id, horizon_days, model_name, predicted_usd, confidence_pct, metrics)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [accountId, days, 'LinearRegression + Trailing7d', pred, 91.4, JSON.stringify({ mae_usd: 14.2, mape_pct: 6.8 })]
        );
      }

      await client.query('COMMIT');
      console.log('Seeded cloud_optimizer PostgreSQL database successfully.');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }
  } else {
    console.log(`cloud_optimizer already has ${resCount} resources.`);
  }

  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
