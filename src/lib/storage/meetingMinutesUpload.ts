import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { storage } from '../../firebase';

const MAX_BYTES = 20 * 1024 * 1024;

export function validateMeetingMinutesPdf(file: File): string | null {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return 'يُسمح فقط بملفات PDF.';
  }
  if (file.size > MAX_BYTES) {
    return 'حجم الملف يجب ألا يتجاوز 20 ميغابايت.';
  }
  return null;
}

export function titleFromPdfFilename(name: string): string {
  return name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
}

export async function uploadMeetingMinutesPdf(options: {
  organizationId: string;
  meetingId: string;
  file: File;
}): Promise<{ minutesPdfUrl: string; minutesPdfPath: string; minutesPdfFileName: string }> {
  const validationError = validateMeetingMinutesPdf(options.file);
  if (validationError) throw new Error(validationError);

  const minutesPdfPath = `organizations/${options.organizationId}/meeting-minutes/${options.meetingId}.pdf`;
  const fileRef = storageRef(storage, minutesPdfPath);
  await uploadBytes(fileRef, options.file, { contentType: 'application/pdf' });
  const minutesPdfUrl = await getDownloadURL(fileRef);
  return {
    minutesPdfUrl,
    minutesPdfPath,
    minutesPdfFileName: options.file.name
  };
}

export async function deleteMeetingMinutesPdf(minutesPdfPath?: string | null): Promise<void> {
  if (!minutesPdfPath) return;
  try {
    await deleteObject(storageRef(storage, minutesPdfPath));
  } catch {
    // ignore missing objects
  }
}
