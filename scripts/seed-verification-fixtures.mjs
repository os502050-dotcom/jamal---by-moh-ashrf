/**
 * Seeds a temporary admin account and enough sample records to exercise the
 * application's screens during a readiness walkthrough.
 *
 * Everything written carries `_verificationFixture: true`, so the companion
 * --purge run removes exactly what this script created and nothing else.
 *
 * Usage:
 *   node scripts/seed-verification-fixtures.mjs          # create
 *   node scripts/seed-verification-fixtures.mjs --purge  # remove
 */
import fs from 'node:fs';
import path from 'node:path';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const DATABASE_ID = process.env.VERIFY_DATABASE_ID || 'ai-studio-f51477a9-6e6e-48c9-8400-fe0c4a744e99';
const ORG_ID = process.env.VERIFY_ORG_ID || 'jamal-khair-main';
const TEST_EMAIL = 'readiness-check@jamal-alkhair.local';
const TEST_PASSWORD = process.env.VERIFY_TEST_PASSWORD || 'VerifyReadiness2026!';
const MARKER = '_verificationFixture';

const purge = process.argv.includes('--purge');
const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() || './firebase-credentials.json';
const credential = cert(JSON.parse(fs.readFileSync(path.resolve(keyPath), 'utf8')));
const app = initializeApp({ credential, projectId: credential.projectId });
const db = getFirestore(app, DATABASE_ID);
const auth = getAuth(app);

const org = () => db.collection('organizations').doc(ORG_ID);

async function ensureAuthUser() {
  try {
    const existing = await auth.getUserByEmail(TEST_EMAIL);
    await auth.updateUser(existing.uid, { password: TEST_PASSWORD, disabled: false });
    return existing.uid;
  } catch {
    const created = await auth.createUser({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      displayName: 'فحص الجاهزية',
    });
    return created.uid;
  }
}

async function removeAuthUser() {
  try {
    const existing = await auth.getUserByEmail(TEST_EMAIL);
    await auth.deleteUser(existing.uid);
    console.log('حُذف حساب الاختبار من Firebase Auth');
  } catch {
    console.log('حساب الاختبار غير موجود في Firebase Auth');
  }
}

const beneficiary = (index) => ({
  [MARKER]: true,
  beneficiaryCode: `VF-${String(index).padStart(4, '0')}`,
  fullName: `مستفيد تجريبي ${index}`,
  nationalId: `9${String(index).padStart(9, '0')}`,
  phone: `059${String(1000000 + index)}`,
  gender: index % 2 === 0 ? 'ذكر' : 'أنثى',
  maritalStatus: index % 3 === 0 ? 'أعزب' : 'متزوج',
  province: 'غزة',
  city: 'غزة',
  neighborhood: 'الرمال',
  detailedAddress: `شارع تجريبي ${index}`,
  familyMembers: 3 + (index % 6),
  childrenCount: index % 5,
  monthlyIncome: 400 + index * 25,
  totalFamilyIncome: 400 + index * 25,
  incomeSource: 'عمل حر',
  housingType: index % 2 === 0 ? 'ملك' : 'إيجار',
  housingCondition: 'متوسطة',
  status: 'active',
  organizationId: ORG_ID,
  applicationDate: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

const aidRequest = (index, beneficiaryId) => ({
  [MARKER]: true,
  requestCode: `RQ-VF-${String(index).padStart(4, '0')}`,
  beneficiaryId,
  beneficiaryName: `مستفيد تجريبي ${index}`,
  type: ['مساعدة مالية', 'طرد غذائي', 'كسوة', 'علاج'][index % 4],
  amount: 150 + index * 50,
  status: ['pending', 'approved', 'rejected', 'completed'][index % 4],
  priority: ['low', 'medium', 'high'][index % 3],
  organizationId: ORG_ID,
  notes: 'سجل تجريبي لفحص الجاهزية',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

const budget = (index) => ({
  [MARKER]: true,
  name: `بند ميزانية تجريبي ${index}`,
  category: ['مساعدات نقدية', 'طرود غذائية', 'تشغيل', 'صحة'][index % 4],
  allocated: 10000 + index * 2500,
  spent: 2000 + index * 500,
  currency: 'ILS',
  organizationId: ORG_ID,
  year: new Date().getFullYear(),
  createdAt: new Date().toISOString(),
});

async function purgeCollection(name) {
  const snapshot = await org().collection(name).where(MARKER, '==', true).get();
  let removed = 0;
  for (const document of snapshot.docs) {
    await document.ref.delete();
    removed += 1;
  }
  console.log(`${name}: حُذف ${removed}`);
}

if (purge) {
  for (const name of ['beneficiaries', 'aidRequests', 'budgets']) await purgeCollection(name);
  await removeAuthUser();
  const userDocument = db.collection('users').where('email', '==', TEST_EMAIL);
  for (const document of (await userDocument.get()).docs) await document.ref.delete();
  console.log('\nاكتمل التنظيف.');
  process.exit(0);
}

const uid = await ensureAuthUser();

await db.collection('users').doc(uid).set({
  [MARKER]: true,
  uid,
  email: TEST_EMAIL,
  name: 'فحص الجاهزية',
  username: 'readiness-check',
  role: 'Admin',
  status: 'Approved',
  isSuperAdmin: true,
  permissions: [],
  organizationId: ORG_ID,
  accessibleOrganizations: [ORG_ID],
  createdAt: new Date().toISOString(),
});

const beneficiaryIds = [];
for (let index = 1; index <= 12; index += 1) {
  const reference = org().collection('beneficiaries').doc(`vf-beneficiary-${index}`);
  await reference.set(beneficiary(index));
  beneficiaryIds.push(reference.id);
}

for (let index = 1; index <= 10; index += 1) {
  await org()
    .collection('aidRequests')
    .doc(`vf-request-${index}`)
    .set(aidRequest(index, beneficiaryIds[index % beneficiaryIds.length]));
}

for (let index = 1; index <= 6; index += 1) {
  await org().collection('budgets').doc(`vf-budget-${index}`).set(budget(index));
}

console.log('حساب الاختبار :', TEST_EMAIL);
console.log('كلمة المرور   :', TEST_PASSWORD);
console.log('uid           :', uid);
console.log('\nالبيانات: 12 مستفيد، 10 طلبات، 6 بنود ميزانية — كلها معلّمة بـ', MARKER);
process.exit(0);
