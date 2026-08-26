/**
 * Resolves the Firebase project that a maintenance or test script writes to.
 *
 * Every one of these scripts used to carry a hardcoded fallback:
 *
 *   const projectId = process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0227374523';
 *
 * and that literal is the production project. A renamed .env, a CI job without
 * the environment loaded, or a shell that never sourced it would therefore
 * point a test seed at live data with no warning at all — the failure was
 * silent and it pointed the wrong way. There is no default any more: an unset
 * variable is a hard error, and the production project is refused unless the
 * caller passes --allow-production explicitly.
 */

import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';

/** Known production targets. Extend via PRODUCTION_FIREBASE_PROJECT_IDS / _DATABASE_IDS (comma-separated). */
const BUILT_IN_PRODUCTION_PROJECT_IDS = ['gen-lang-client-0227374523'];
const BUILT_IN_PRODUCTION_DATABASE_IDS = ['ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df'];

const ALLOW_PRODUCTION_FLAG = '--allow-production';

/**
 * An emulator target cannot be production, whatever ids it carries: the Admin
 * SDK routes every call to the local host named by these variables and never
 * reaches Google's servers.
 */
export function isEmulatorTarget() {
  return Boolean(process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST);
}

function parseList(value) {
  return String(value || '')
    .split(',')
    .map(entry => entry.trim())
    .filter(Boolean);
}

function productionProjectIds() {
  return new Set([
    ...BUILT_IN_PRODUCTION_PROJECT_IDS,
    ...parseList(process.env.PRODUCTION_FIREBASE_PROJECT_IDS)
  ]);
}

function productionDatabaseIds() {
  return new Set([
    ...BUILT_IN_PRODUCTION_DATABASE_IDS,
    ...parseList(process.env.PRODUCTION_FIREBASE_DATABASE_IDS)
  ]);
}

/**
 * @param {{ argv?: string[], purpose?: string }} [options]
 * @returns {{ projectId: string, databaseId: string, isProduction: boolean, isEmulator: boolean, allowProduction: boolean }}
 */
export function resolveFirebaseTarget(options = {}) {
  const argv = options.argv || process.argv;
  const purpose = options.purpose || 'This script';
  const allowProduction = argv.includes(ALLOW_PRODUCTION_FLAG);

  const projectId = String(process.env.FIREBASE_PROJECT_ID || '').trim();
  const databaseId = String(process.env.FIREBASE_DATABASE_ID || '').trim();

  const missing = [];
  if (!projectId) missing.push('FIREBASE_PROJECT_ID');
  if (!databaseId) missing.push('FIREBASE_DATABASE_ID');
  if (missing.length) {
    throw new Error(
      `${purpose} refuses to run without an explicit Firebase target.\n` +
        `Missing: ${missing.join(', ')}\n` +
        'Set them in .env (or export them) and try again. There is deliberately no default: ' +
        'the previous fallback pointed at the production project.'
    );
  }

  const isEmulator = isEmulatorTarget();
  const isProduction =
    !isEmulator &&
    (productionProjectIds().has(projectId) || productionDatabaseIds().has(databaseId));

  if (isProduction && !allowProduction) {
    throw new Error(
      `${purpose} is pointed at the PRODUCTION Firebase target and was refused.\n` +
        `  project:  ${projectId}\n` +
        `  database: ${databaseId}\n` +
        'These scripts seed fixtures, rewrite custom claims and mint ID tokens — none of that ' +
        'belongs on live data.\n' +
        `If you genuinely intend it, re-run with ${ALLOW_PRODUCTION_FLAG}.`
    );
  }

  return { projectId, databaseId, isProduction, isEmulator, allowProduction };
}

/** Prints the resolved target so a run is never ambiguous about what it just wrote to. */
export function announceFirebaseTarget(target, label = 'Firebase target') {
  let suffix = '';
  if (target.isProduction) suffix = '  ⚠️ PRODUCTION (--allow-production)';
  else if (target.isEmulator) suffix = '  (emulator — offline, no credentials)';
  console.info(`${label}: ${target.projectId} / ${target.databaseId}${suffix}`);
}

/**
 * Builds the Admin app for a resolved target.
 *
 * Against an emulator there is deliberately no credential: a demo- project runs
 * entirely offline, and handing it a real service account would defeat the
 * isolation the emulator exists to provide.
 */
export function createAdminApp(target) {
  const existing = getApps()[0];
  if (existing) return existing;

  if (target.isEmulator) {
    return initializeApp({ projectId: target.projectId });
  }

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  const credential = serviceAccountPath
    ? cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')))
    : applicationDefault();
  return initializeApp({ credential, projectId: target.projectId });
}

/** Identity Toolkit base URL — the emulator serves the same REST surface locally. */
export function identityToolkitBaseUrl() {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  return host
    ? `http://${host}/identitytoolkit.googleapis.com/v1`
    : 'https://identitytoolkit.googleapis.com/v1';
}
