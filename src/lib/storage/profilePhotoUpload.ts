import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { storage } from '../../firebase';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

export function validateProfilePhotoFile(file: File): string | null {
  if (!ALLOWED_TYPES.has(file.type)) {
    return 'يُسمح فقط بصور JPEG أو PNG أو WebP.';
  }
  if (file.size > MAX_BYTES) {
    return 'حجم الصورة يجب ألا يتجاوز 5 ميغابايت.';
  }
  return null;
}

export async function uploadProfilePhoto(options: {
  organizationId: string;
  collection: 'boardMembers' | 'staffMembers';
  recordId: string;
  file: File;
}): Promise<{ photoUrl: string; photoStoragePath: string }> {
  const validationError = validateProfilePhotoFile(options.file);
  if (validationError) throw new Error(validationError);

  const safeName = options.file.name.replace(/[^\w.\-]+/g, '_').slice(0, 80);
  const photoStoragePath = `organizations/${options.organizationId}/${options.collection}/${options.recordId}/avatar/${Date.now()}_${safeName}`;
  const fileRef = storageRef(storage, photoStoragePath);
  await uploadBytes(fileRef, options.file, { contentType: options.file.type });
  const photoUrl = await getDownloadURL(fileRef);
  return { photoUrl, photoStoragePath };
}

export async function deleteProfilePhoto(photoStoragePath?: string | null): Promise<void> {
  if (!photoStoragePath) return;
  try {
    await deleteObject(storageRef(storage, photoStoragePath));
  } catch {
    // ignore missing objects
  }
}
