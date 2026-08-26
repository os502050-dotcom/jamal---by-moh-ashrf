/**
 * Export Firebase ID tokens per role for TestSprite / API governance tests.
 *
 * Usage:
 *   node scripts/export-testsprite-tokens.mjs
 *   node scripts/export-testsprite-tokens.mjs --write-env .env.testsprite
 *
 * Requires: FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_WEB_API_KEY (or VITE_FIREBASE_API_KEY)
 */
import 'dotenv/config';
import fs from 'node:fs';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import {
  announceFirebaseTarget,
  createAdminApp,
  identityToolkitBaseUrl,
  resolveFirebaseTarget
} from './firebase-target.mjs';
import {
  TESTSPRITE_FIXTURE_USERS,
  TESTSPRITE_FIXTURES,
  TESTSPRITE_ORG_ID
} from './testsprite-config.mjs';

const firebaseTarget = resolveFirebaseTarget({ purpose: 'The TestSprite token exporter' });
announceFirebaseTarget(firebaseTarget);
const projectId = firebaseTarget.projectId;
const databaseId = firebaseTarget.databaseId;
const webApiKey =
  process.env.FIREBASE_WEB_API_KEY ||
  process.env.VITE_FIREBASE_API_KEY ||
  '';

const app = createAdminApp(firebaseTarget);
const auth = getAuth(app);
const db = getFirestore(app, databaseId);

async function customTokenToIdToken(customToken) {
  if (!webApiKey) {
    throw new Error('Set FIREBASE_WEB_API_KEY or VITE_FIREBASE_API_KEY to exchange custom tokens.');
  }

  const response = await fetch(
    `${identityToolkitBaseUrl()}/accounts:signInWithCustomToken?key=${webApiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: customToken, returnSecureToken: true })
    }
  );
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error?.message || 'Failed to exchange custom token.');
  }
  return payload.idToken;
}

const writeEnvPath = process.argv.includes('--write-env')
  ? process.argv[process.argv.indexOf('--write-env') + 1]
  : null;

/** Accounts that exist purely for testing. Anything else is treated as a real person. */
const FIXTURE_EMAIL_DOMAIN = '@jamal-alkhair.local';

/**
 * Refuses to mint anything unless the whole tenant is synthetic.
 *
 * Minting an ID token is minting a working credential, so "this environment has
 * no real accounts in it" has to be a checked fact rather than an operator's
 * memory. It was not: an earlier revision of this script walked users/ and took
 * the first document per role, and handed TESTSPRITE_TOKEN_ADMIN a live token
 * for the foundation's own super-admin account. Binding the exporter to fixture
 * emails fixed which accounts get tokens; this fixes which environments are
 * allowed to issue them at all.
 */
async function assertNoHumanAccounts(db) {
  const snapshot = await db.collection('users').get();
  const humans = snapshot.docs.filter(doc => {
    const data = doc.data();
    if (data.testFixture === true) return false;
    return !String(data.email || '').toLowerCase().endsWith(FIXTURE_EMAIL_DOMAIN);
  });

  if (humans.length === 0) return;

  const listed = humans
    .slice(0, 10)
    .map(doc => `  - ${doc.id} (${doc.data().email || 'no email'}, role: ${doc.data().role || '?'})`);
  if (humans.length > 10) listed.push(`  … and ${humans.length - 10} more`);

  throw new Error(
    [
      `Refusing to mint ID tokens: ${humans.length} account(s) in users/ are not test fixtures.`,
      ...listed,
      'An ID token is a working credential. This exporter only runs against a tenant where every',
      'account is synthetic — the Firebase emulator (see docs/TESTSPRITE_ISOLATED_ENV_AR.md) or a',
      'dedicated test project with no human sign-ins.',
      `A fixture account is flagged testFixture:true or uses a ${FIXTURE_EMAIL_DOMAIN} address.`
    ].join('\n')
  );
}

await assertNoHumanAccounts(db);

const tokensByEnv = {};
const organizationId = TESTSPRITE_ORG_ID;
const baseUrl = process.env.TESTSPRITE_BASE_URL || 'http://localhost:3000';

/**
 * Resolve the fixture identity only. The previous implementation walked the
 * whole users/ collection and took the first document per role, which minted a
 * live token for the foundation's own super-admin account — a real credential
 * written to disk and handed to an external test runner.
 */
for (const fixture of TESTSPRITE_FIXTURE_USERS) {
  const snap = await db.collection('users').where('email', '==', fixture.email).limit(1).get();
  if (snap.empty) {
    console.warn(`⚠️ missing fixture user ${fixture.email} (${fixture.role}) — run: node scripts/ensure-testsprite-roles.mjs`);
    continue;
  }

  const doc = snap.docs[0];
  const data = doc.data();
  const userOrg = String(data.organizationId || '');
  if (userOrg !== organizationId) {
    console.warn(`⚠️ skipping ${fixture.email} — org "${userOrg}" ≠ "${organizationId}"`);
    continue;
  }
  if (data.testFixture !== true) {
    console.warn(`⚠️ refusing to mint a token for ${fixture.email}: not flagged testFixture.`);
    continue;
  }

  try {
    const customToken = await auth.createCustomToken(doc.id);
    tokensByEnv[fixture.envKey] = await customTokenToIdToken(customToken);
    console.info(`✓ ${fixture.role}${fixture.isSuperAdmin ? ' (super admin)' : ''} → ${fixture.envKey} (uid: ${doc.id})`);
  } catch (error) {
    console.warn(`⚠️ could not mint token for ${doc.id} (${fixture.role}): ${error.message}`);
  }
}

console.info('\n--- TestSprite environment block ---\n');
console.info(`TESTSPRITE_BASE_URL=${baseUrl}`);
console.info(`TESTSPRITE_ORG_ID=${organizationId}`);

for (const envKey of Object.keys(tokensByEnv)) {
  console.info(`${envKey}=<id token, ${tokensByEnv[envKey].length} chars>`);
}

if (writeEnvPath) {
  const lines = [
    `TESTSPRITE_BASE_URL=${baseUrl}`,
    `TESTSPRITE_ORG_ID=${organizationId}`,
    ...Object.entries(tokensByEnv).map(([k, v]) => `${k}=${v}`),
    '',
    ...Object.entries(TESTSPRITE_FIXTURES).map(([k, v]) => `${k}=${v}`)
  ];
  fs.writeFileSync(writeEnvPath, lines.join('\n'), 'utf8');
  console.info(`\nWrote ${writeEnvPath}`);
}

const missing = TESTSPRITE_FIXTURE_USERS.filter(fixture => !tokensByEnv[fixture.envKey]);
if (missing.length) {
  console.warn('\nMissing tokens for:', missing.map(fixture => fixture.envKey).join(', '));
  console.warn('Run: node scripts/ensure-testsprite-roles.mjs && npx tsx scripts/sync-auth-claims.ts');
}
