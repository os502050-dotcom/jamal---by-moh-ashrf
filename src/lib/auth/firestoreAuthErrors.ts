export type FirestoreAuthErrorKind =
  | 'permission-denied'
  | 'offline'
  | 'wrong-database'
  | 'timeout'
  | 'unknown';

export function classifyFirestoreAuthError(error: unknown): FirestoreAuthErrorKind {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const message = error instanceof Error ? error.message : String(error ?? '');

  if (code === 'permission-denied' || /permission-denied|insufficient permissions/i.test(message)) {
    return 'permission-denied';
  }
  if (/offline|client is offline/i.test(message)) {
    return 'offline';
  }
  if (message === 'TIMEOUT') {
    return 'timeout';
  }
  if (/database.*not found|does not exist|invalid database/i.test(message)) {
    return 'wrong-database';
  }
  return 'unknown';
}

export function arabicMessageForFirestoreAuthError(
  kind: FirestoreAuthErrorKind,
  context: 'login' | 'profile-read' | 'profile-write' = 'login'
): string {
  switch (kind) {
    case 'permission-denied':
      if (context === 'profile-write') {
        return 'تعذر حفظ ملف المستخدم — صلاحيات Firestore تمنع التحديث. سيتم الدخول مؤقتاً؛ تواصل مع مدير النظام لربط حسابك بالمؤسسة.';
      }
      return 'تعذر قراءة ملف المستخدم — قواعد Firestore ترفض الطلب. تأكد من نشر firestore.rules الصحيحة: firebase deploy --only firestore:rules';
    case 'offline':
      return 'لا يوجد اتصال بالإنترنت أو Firestore غير متاح حالياً. تحقق من الشبكة ثم أعد المحاولة.';
    case 'wrong-database':
      return 'معرّف قاعدة Firestore (VITE_FIREBASE_DATABASE_ID) غير صحيح. يجب أن يطابق firebase.json → firestore.database.';
    case 'timeout':
      return 'انتهت مهلة الاتصال بقاعدة البيانات. تحقق من الإنترنت أو جرّب لاحقاً.';
    default:
      if (context === 'profile-read') {
        return 'تعذر تحميل بيانات المستخدم من Firestore. تحقق من الإعدادات وقواعد الأمان.';
      }
      return 'حدث خطأ غير متوقع أثناء الاتصال بقاعدة البيانات.';
  }
}
