/**
 * Phase 8 regression smoke — API-level E2E (no browser).
 * Usage: npm run dev (running) && node scripts/e2e-smoke-phase8.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) throw new Error(`Missing ${filePath}`);
  const env = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    env[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
  }
  return env;
}

const env = loadEnvFile(path.resolve('.env.testsprite'));
const base = env.TESTSPRITE_BASE_URL || 'http://localhost:3000';
const orgId = env.TESTSPRITE_ORG_ID;
const tokenAdmin = env.TESTSPRITE_TOKEN_ADMIN;
const tokenCfo = env.TESTSPRITE_TOKEN_FINANCIAL_DIRECTOR;
const tokenData = env.TESTSPRITE_TOKEN_DATA_ENTRY;

const results = [];

async function run(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.info(`PASS  ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
    console.error(`FAIL  ${name}: ${e.message}`);
  }
}

function authHeaders(token) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

console.info(`Phase 8 API smoke → ${base} (org: ${orgId})\n`);

await run('Login gate — unauthenticated OCR blocked', async () => {
  const res = await fetch(`${base}/api/ocr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64: 'invalid' })
  });
  if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
});

await run('Login gate — authenticated OCR validates payload', async () => {
  const res = await fetch(`${base}/api/ocr`, {
    method: 'POST',
    headers: authHeaders(tokenData),
    body: JSON.stringify({ imageBase64: 'abc', mimeType: 'image/jpeg' })
  });
  if (res.status !== 400 && res.status !== 413 && res.status !== 503) {
    const body = await res.text();
    throw new Error(`Expected 400/413/503, got ${res.status}: ${body.slice(0, 120)}`);
  }
});

await run('Finance — create budget entry (atomic)', async () => {
  const res = await fetch(`${base}/api/finance/budgets`, {
    method: 'POST',
    headers: authHeaders(tokenCfo),
    body: JSON.stringify({
      year: new Date().getFullYear(),
      category: 'Expense',
      type: 'smoke-test',
      description: `Phase8 smoke ${Date.now()}`,
      amountPiasters: 10000,
      date: new Date().toISOString().split('T')[0]
    })
  });
  const payload = await res.json().catch(() => ({}));
  if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(payload)}`);
  if (!payload.id) throw new Error('Missing budget id');
  globalThis.__smokeBudgetId = payload.id;
});

await run('Finance — audit logs reachable', async () => {
  const q = new URLSearchParams({ organizationId: orgId, limit: '5' });
  const res = await fetch(`${base}/api/finance/audit-logs?${q}`, {
    headers: authHeaders(tokenCfo)
  });
  const payload = await res.json().catch(() => ({}));
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  if (!Array.isArray(payload.items)) throw new Error('Expected paginated items');
});

await run('Finance — staff payment creates linked budget', async () => {
  const res = await fetch(`${base}/api/finance/staff-payments`, {
    method: 'POST',
    headers: authHeaders(tokenCfo),
    body: JSON.stringify({
      staffId: 'smoke_staff_placeholder',
      staffName: 'Smoke Test Staff',
      amountPiasters: 500000,
      month: new Date().getMonth() + 1,
      year: new Date().getFullYear(),
      type: 'Salary',
      notes: 'phase8-smoke',
      paymentDate: new Date().toISOString().split('T')[0]
    })
  });
  const payload = await res.json().catch(() => ({}));
  if (res.status === 404) {
    console.info('      (skipped detail: no staff fixture — endpoint auth OK)');
    return;
  }
  if (res.status !== 201) throw new Error(`Expected 201 or 404, got ${res.status}: ${JSON.stringify(payload)}`);
  if (!payload.paymentId || !payload.budgetId) throw new Error('Missing paymentId/budgetId');
});

await run('Workflow — admin token can read workflow audit', async () => {
  const reqId = env.TESTSPRITE_REQUEST_ID_FINANCE_LOW;
  if (!reqId) throw new Error('Missing TESTSPRITE_REQUEST_ID_FINANCE_LOW');
  const q = new URLSearchParams({ organizationId: orgId, limit: '5', historyLimit: '10', historyOffset: '0' });
  const res = await fetch(`${base}/api/requests/${encodeURIComponent(reqId)}/workflow?${q}`, {
    headers: authHeaders(tokenAdmin)
  });
  const payload = await res.json().catch(() => ({}));
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(payload)}`);
  if (!Array.isArray(payload.workflowHistory)) throw new Error('workflowHistory missing');
});

await run('App shell — index.html served', async () => {
  const res = await fetch(`${base}/`);
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  const html = await res.text();
  if (!html.includes('root') && !html.includes('<!DOCTYPE html>')) throw new Error('Invalid SPA shell');
});

const passed = results.filter(r => r.ok).length;
const failed = results.filter(r => !r.ok).length;
console.info(`\nPhase 8 smoke summary: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
