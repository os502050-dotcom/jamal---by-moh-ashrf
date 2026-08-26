import {
  collection,
  deleteField,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  type FieldValue
} from 'firebase/firestore';
import { db, logActivity } from '../../firebase';
import type { User } from '../../types';
import { deletePersonalSignatureImage, uploadPersonalSignatureImage } from '../storage/signatureUpload';
import type { SignatureType } from './personalSignature';

export type PersonalSignaturePayload = {
  signatureType: SignatureType;
  personalSignature: string;
  signatureImageUrl?: string;
  signatureStoragePath?: string;
  imageFile?: File | null;
  previousStoragePath?: string | null;
};

type SignatureFirestorePatch = Record<string, string | FieldValue>;

function buildSignatureFirestorePatch(options: {
  personalSignature: string;
  signatureType: SignatureType;
  signatureImageUrl: string;
  signatureStoragePath: string;
  completedAt: string;
  includeUserFields?: boolean;
}): SignatureFirestorePatch {
  const patch: SignatureFirestorePatch = {
    personalSignature: options.personalSignature,
    signatureType: options.signatureType,
    updatedAt: options.completedAt
  };

  if (options.includeUserFields) {
    patch.signature = options.personalSignature;
    patch.signatureSetupCompletedAt = options.completedAt;
  }

  if (options.signatureImageUrl) {
    patch.signatureImageUrl = options.signatureImageUrl;
    patch.signatureStoragePath = options.signatureStoragePath;
  } else {
    patch.signatureImageUrl = deleteField();
    patch.signatureStoragePath = deleteField();
  }

  return patch;
}

export function formatSignatureSaveError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/permission-denied|insufficient permissions/i.test(message)) {
    return 'تعذر حفظ التوقيع بسبب صلاحيات غير كافية. تواصل مع المشرف إن استمر الخطأ.';
  }
  if (/unsupported field value|undefined/i.test(message)) {
    return 'تعذر حفظ التوقيع: بيانات غير صالحة. جرّب نوع توقيع آخر.';
  }
  if (/storage\//i.test(message)) {
    return 'تعذر رفع صورة التوقيع. تحقق من الاتصال وحجم الملف ثم أعد المحاولة.';
  }
  return 'تعذر حفظ التوقيع. يرجى المحاولة مرة أخرى.';
}

export async function savePersonalSignature(options: {
  user: User;
  organizationId?: string | null;
  payload: PersonalSignaturePayload;
}): Promise<User> {
  const { user, payload } = options;
  let signatureImageUrl = payload.signatureImageUrl || '';
  let signatureStoragePath = payload.signatureStoragePath || '';
  let personalSignature = payload.personalSignature.trim();

  if (payload.imageFile) {
    if (payload.previousStoragePath && payload.previousStoragePath !== signatureStoragePath) {
      await deletePersonalSignatureImage(payload.previousStoragePath);
    }
    const uploaded = await uploadPersonalSignatureImage({
      userId: user.uid,
      file: payload.imageFile
    });
    signatureImageUrl = uploaded.signatureImageUrl;
    signatureStoragePath = uploaded.signatureStoragePath;
    personalSignature = signatureImageUrl;
  }

  const now = new Date().toISOString();
  const userPatch = buildSignatureFirestorePatch({
    personalSignature,
    signatureType: payload.signatureType,
    signatureImageUrl,
    signatureStoragePath,
    completedAt: now,
    includeUserFields: true
  });

  await updateDoc(doc(db, 'users', user.uid), userPatch);

  const organizationId = options.organizationId?.trim() || user.organizationId?.trim();
  if (organizationId) {
    await syncSignatureToGovernanceRecords({
      organizationId,
      userId: user.uid,
      patch: buildSignatureFirestorePatch({
        personalSignature,
        signatureType: payload.signatureType,
        signatureImageUrl,
        signatureStoragePath,
        completedAt: now
      })
    });
  }

  try {
    await logActivity(user.uid, 'تحديث التوقيع الشخصي', 'تم حفظ التوقيع الشخصي للاعتمادات والمستندات الرسمية');
  } catch (activityError) {
    console.warn('Signature saved but activity log failed', activityError);
  }

  return {
    ...user,
    personalSignature,
    signature: personalSignature,
    signatureType: payload.signatureType,
    signatureImageUrl: signatureImageUrl || undefined,
    signatureStoragePath: signatureStoragePath || undefined,
    signatureSetupCompletedAt: now
  };
}

async function syncSignatureToGovernanceRecords(options: {
  organizationId: string;
  userId: string;
  patch: SignatureFirestorePatch;
}): Promise<void> {
  const { organizationId, userId, patch } = options;

  const boardQuery = query(
    collection(db, 'organizations', organizationId, 'boardMembers'),
    where('linkedUserId', '==', userId)
  );

  const boardSnap = await getDocs(boardQuery);
  const updates = boardSnap.docs.map(boardDoc => updateDoc(boardDoc.ref, patch));

  try {
    const staffQuery = query(
      collection(db, 'organizations', organizationId, 'staffMembers'),
      where('linkedUserId', '==', userId)
    );
    const staffSnap = await getDocs(staffQuery);
    updates.push(...staffSnap.docs.map(staffDoc => updateDoc(staffDoc.ref, patch)));
  } catch (staffReadError) {
    console.warn('Skipped staff signature sync because linked staff records are not readable', staffReadError);
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }
}
