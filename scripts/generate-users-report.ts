import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { mergeEffectivePermissions, formatPermissionLabelsAr } from '../shared/rbac/index.ts';

const projectId = process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0227374523';
const databaseId = process.env.FIREBASE_DATABASE_ID || 'ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df';
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
const credential = serviceAccountPath
  ? cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')))
  : applicationDefault();
const app = getApps()[0] || initializeApp({ credential, projectId });
const db = getFirestore(app, databaseId);

function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

async function main() {
  const snapshot = await db.collection('users').get();

  const rows: string[] = [
    ['uid', 'الاسم', 'البريد الإلكتروني', 'الدور', 'الحالة', 'المؤسسة', 'صلاحيات الدور الافتراضية', 'صلاحيات مخصصة إضافية', 'كل الصلاحيات الفعلية']
      .map(csvEscape)
      .join(',')
  ];

  const roleCounts: Record<string, number> = {};
  const statusCounts: Record<string, number> = {};

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const role = String(data.role || data.roleId || 'غير محدد');
    const status = String(data.status || 'غير محدد');
    const customPermissions: string[] = Array.isArray(data.permissions)
      ? data.permissions.filter((v: unknown): v is string => typeof v === 'string')
      : [];
    const effectivePermissions = mergeEffectivePermissions(role, customPermissions);
    const roleDefaultPermissions = mergeEffectivePermissions(role, []);
    const customOnly = effectivePermissions.filter(p => !roleDefaultPermissions.includes(p));

    roleCounts[role] = (roleCounts[role] || 0) + 1;
    statusCounts[status] = (statusCounts[status] || 0) + 1;

    rows.push(
      [
        doc.id,
        data.name || '',
        data.email || '',
        role,
        status,
        data.organizationId || '',
        formatPermissionLabelsAr(roleDefaultPermissions).join(' | '),
        formatPermissionLabelsAr(customOnly).join(' | ') || '—',
        formatPermissionLabelsAr(effectivePermissions).join(' | ')
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  const outDir = path.resolve('reports');
  fs.mkdirSync(outDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const csvPath = path.join(outDir, `users-permissions-${timestamp}.csv`);
  fs.writeFileSync(csvPath, '﻿' + rows.join('\n'), 'utf8'); // BOM for Excel Arabic support

  console.info('='.repeat(60));
  console.info(`تقرير المستخدمين والصلاحيات`);
  console.info('='.repeat(60));
  console.info(`إجمالي عدد المستخدمين: ${snapshot.size}`);
  console.info('\nحسب الدور:');
  for (const [role, count] of Object.entries(roleCounts).sort((a, b) => b[1] - a[1])) {
    console.info(`  ${role}: ${count}`);
  }
  console.info('\nحسب الحالة:');
  for (const [status, count] of Object.entries(statusCounts).sort((a, b) => b[1] - a[1])) {
    console.info(`  ${status}: ${count}`);
  }
  console.info('\n' + '='.repeat(60));
  console.info(`تم حفظ التقرير التفصيلي (CSV) في: ${csvPath}`);
  console.info('='.repeat(60));
}

main().catch(error => {
  console.error('فشل توليد التقرير:', error);
  process.exit(1);
});
