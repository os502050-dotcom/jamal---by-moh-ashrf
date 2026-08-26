import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { storage } from '../../firebase';
import { validateProfilePhotoFile } from './profilePhotoUpload';

export async function uploadPersonalSignatureImage(options: {
  userId: string;
  file: File;
}): Promise<{ signatureImageUrl: string; signatureStoragePath: string }> {
  const validationError = validateProfilePhotoFile(options.file);
  if (validationError) throw new Error(validationError);

  const safeName = options.file.name.replace(/[^\w.\-]+/g, '_').slice(0, 80);
  const signatureStoragePath = `users/${options.userId}/signature/${Date.now()}_${safeName}`;
  const fileRef = storageRef(storage, signatureStoragePath);
  await uploadBytes(fileRef, options.file, { contentType: options.file.type });
  const signatureImageUrl = await getDownloadURL(fileRef);
  return { signatureImageUrl, signatureStoragePath };
}

export async function deletePersonalSignatureImage(signatureStoragePath?: string | null): Promise<void> {
  if (!signatureStoragePath) return;
  try {
    await deleteObject(storageRef(storage, signatureStoragePath));
  } catch {
    // ignore missing objects
  }
}
