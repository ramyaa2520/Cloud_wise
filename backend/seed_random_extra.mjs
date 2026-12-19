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

function readDatabaseUrl() {
  const envText = fs.readFileSync(ENV_PATH, 'utf8');
  const match = envText.match(/^DATABASE_URL=(.+)$/m);
  if (!match) throw new Error('DATABASE_URL not found in backend/.env');
  const u = new URL(match[1].trim());
  u.pathname = '/cloud_optimizer';
  return u.toString();
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function rand(min, max) {
  return Number((min + Math.random() * (max - min)).toFixed(2));
}

async function main() {
  const client = new Client({ connectionString: readDatabaseUrl() });
  await client.connect();

  await client.query('BEGIN');
  try {
    // 1. Add 4 random team users with different RBAC roles
    const teamUsers = [
      ['Priya Nair', 'priya.nair@acme-cloud.io', 'Acme Corporation', 'Admin', 'priya1234'],
      ['Rohan Verma', 'rohan.verma@acme-cloud.io', 'Acme Corporation', 'DevOps Engineer', 'rohan1234'],
      ['Sneha Iyer', 'sneha.iyer@acme-cloud.io', 'Acme Corporation', 'Finance Analyst', 'sneha1234'],
      ['Marcus Chen', 'marcus.chen@acme-cloud.io', 'Acme Corporation', 'Viewer', 'marcus1234']
    ];

    for (const [name, email, workspace, roleName, pw] of teamUsers) {
      const existing = await client.query('SELECT id FROM users WHERE email = $1', [email]);
      if (existing.rowCount === 0) {
        const uIns = await client.query(
          `INSERT INTO users (name, email, workspace, password_hash) VALUES ($1, $2, $3, $4) RETURNING id`,
          [name, email, workspace, hashPassword(pw)]
        );
        const roleRow = await client.query('SELECT id FROM roles WHERE name = $1', [roleName]);
        if (roleRow.rowCount > 0) {
          await client.query(
            `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [uIns.rows[0].id, roleRow.rows[0].id]
          );
        }
      }
    }

    // 2. Get existing account_id and all distinct dates from billing_records
    const accRow = await client.query('SELECT id FROM cloud_accounts LIMIT 1');
    const accountId = accRow.rows[0].id;
    const daysRows = await client.query('SELECT DISTINCT day::text AS day FROM billing_records ORDER BY day ASC');
    const days = daysRows.rows.map((r) => r.day);

    // 3. Add 6 new random cloud resources + 90 days of metrics & billing
    const extraResources = [
      ['ec2-rand-101', 'ml-training-gpu-01', 'EC2', 'g5.2xlarge', 'ap-south-1', 'staging', 'running', null, 420.0, 0, 8.5, 21.0],
      ['rds-rand-102', 'payment-gateway-rds', 'RDS', 'db.r6g.xlarge', 'ap-south-1', 'prod', 'running', 500, 290.0, 0, 54.0, 68.0],
      ['s3-rand-103', 'cdn-media-bucket', 'S3', 'Standard-IA', 'ap-south-1', 'prod', 'running', 4200, 115.0, 0, 0.0, 0.0],
      ['ec2-rand-104', 'k8s-worker-node-09', 'EC2', 'c6i.2xlarge', 'ap-southeast-1', 'prod', 'running', null, 245.0, 0, 74.0, 63.0],
      ['ebs-rand-105', 'backup-archive-vol', 'EBS', 'gp3-1TB', 'ap-southeast-1', 'dev', 'available', 1000, 82.0, 62, 0.0, 0.0],
      ['ec2-rand-106', 'qa-loadgen-runner', 'EC2', 'm5.xlarge', 'ap-south-1', 'dev', 'running', null, 138.0, 0, 4.2, 14.5]
    ];

    const newResUuids = {};
    for (const [uid, name, svc, rtype, region, env, state, cap, monthlyUsd, unattached, baseCpu, baseMem] of extraResources) {
      const exists = await client.query(
        'SELECT id FROM cloud_resources WHERE account_id = $1 AND resource_uid = $2',
        [accountId, uid]
      );
      if (exists.rowCount > 0) {
        newResUuids[uid] = exists.rows[0].id;
        continue;
      }

      const rIns = await client.query(
        `INSERT INTO cloud_resources
          (account_id, resource_uid, name, service, resource_type, region, environment, state, capacity_gb, nominal_monthly_usd, unattached_days)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [accountId, uid, name, svc, rtype, region, env, state, cap, monthlyUsd, unattached]
      );
      const resId = rIns.rows[0].id;
      newResUuids[uid] = resId;

      for (let i = 0; i < days.length; i++) {
        const day = days[i];
        const cpu = svc === 'EC2' || svc === 'RDS' ? Math.min(99, Math.max(0.5, rand(baseCpu * 0.7, baseCpu * 1.3))) : null;
        const mem = svc === 'EC2' || svc === 'RDS' ? Math.min(99, Math.max(5, rand(baseMem * 0.85, baseMem * 1.15))) : null;
        const net = svc === 'EC2' ? rand(120, 4200) : svc === 'S3' ? rand(800, 9500) : rand(20, 450);

        await client.query(
          `INSERT INTO resource_metrics (day, resource_id, cpu_pct, memory_pct, network_mb, storage_used_gb)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
          [day, resId, cpu, mem, net, cap ? rand(cap * 0.3, cap * 0.75) : null]
        );

        const baseUsd = Number((monthlyUsd / 30).toFixed(4));
        const spike = i === days.length - 4 && uid === 'ec2-rand-101' ? rand(35, 55) : 0;
        const usageUsd = Number((rand(0.15, baseUsd * 0.45) + spike).toFixed(4));
        const costUsd = Number((baseUsd + usageUsd).toFixed(4));

        await client.query(
          `INSERT INTO billing_records (day, resource_id, base_usd, usage_usd, cost_usd)
           VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
          [day, resId, baseUsd, usageUsd, costUsd]
        );
      }
    }

    // 4. Add 2 extra recommendations if not present
    const demoUser = (await client.query(`SELECT id FROM users WHERE email = 'alex.smith@acme-cloud.io'`)).rows[0]?.id;
    const extraRecs = [
      [
        'REC-901',
        'ec2-rand-101',
        'idle',
        'Schedule GPU instance g5.2xlarge off-hours in staging',
        'g5.2xlarge',
        'Scheduled (9am–7pm IST)',
        420.0,
        168.0,
        252.0,
        'High',
        'Low',
        95,
        'GPU staging node averages 8.5% CPU and sits idle overnight.'
      ],
      [
        'REC-902',
        'ebs-rand-105',
        'unused_storage',
        'Snapshot and remove unattached 1TB gp3 volume',
        'gp3-1TB',
        'EBS Snapshot Archive',
        82.0,
        12.0,
        70.0,
        'High',
        'Low',
        96,
        'Volume backup-archive-vol has been unattached for 62 days in dev.'
      ],
      [
        'REC-903',
        'ec2-rand-106',
        'idle',
        'Stop idle QA load-generator m5.xlarge when not testing',
        'm5.xlarge',
        'On-demand start/stop',
        138.0,
        0.0,
        138.0,
        'Medium',
        'Low',
        93,
        'QA runner averaged 4.2% CPU over the last 7 days.'
      ]
    ];

    for (const [code, uid, issue, action, curCfg, propCfg, curUsd, propUsd, savUsd, prio, risk, conf, ev] of extraRecs) {
      const exists = await client.query('SELECT id FROM optimization_recommendations WHERE code = $1', [code]);
      if (exists.rowCount === 0 && newResUuids[uid]) {
        const recIns = await client.query(
          `INSERT INTO optimization_recommendations
            (code, resource_id, issue, recommended_action, current_config, proposed_config,
             current_monthly_usd, proposed_monthly_usd, estimated_savings_usd, priority, risk_level,
             confidence_pct, supporting_evidence, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'Pending') RETURNING id`,
          [code, newResUuids[uid], issue, action, curCfg, propCfg, curUsd, propUsd, savUsd, prio, risk, conf, ev]
        );
        await client.query(
          `INSERT INTO approval_requests (recommendation_id, requested_by, status) VALUES ($1,$2,'Pending')`,
          [recIns.rows[0].id, demoUser]
        );
      }
    }

    // 5. Add 1 extra anomaly + 2 notifications
    const anomExists = await client.query(`SELECT id FROM anomalies WHERE title LIKE '%ml-training-gpu-01%'`);
    if (anomExists.rowCount === 0) {
      await client.query(
        `INSERT INTO anomalies (resource_id, detected_day, service, title, explanation, observed_value, expected_value, deviation_pct, severity)
         VALUES ($1, $2, 'EC2', 'GPU spend spike on ml-training-gpu-01', 'Staging GPU compute jumped +240% during an unscheduled overnight run.', 62.40, 18.30, 241.0, 'red')`,
        [newResUuids['ec2-rand-101'], days[days.length - 4] || '2026-12-14']
      );
    }

    await client.query('COMMIT');
    console.log('Added random team users, 6 new cloud resources (with 90d metrics & billing), 3 recommendations, and 1 anomaly.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }

  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
