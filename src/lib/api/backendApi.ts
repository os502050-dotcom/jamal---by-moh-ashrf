import { auth } from '../../firebase';

export class BackendApiUnavailableError extends Error {
  constructor(message = 'خادم API غير متاح في نسخة الاستضافة الثابتة.') {
    super(message);
    this.name = 'BackendApiUnavailableError';
  }
}

export function isStaticHostingDeployment(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('.web.app') || host.endsWith('.firebaseapp.com');
}

/** Whether the SPA should attempt Express /api/* calls. */
export function isBackendApiExpected(): boolean {
  const explicit = import.meta.env.VITE_BACKEND_API_AVAILABLE;
  if (explicit === 'true') return true;
  if (explicit === 'false') return false;
  if (import.meta.env.DEV) return true;
  return !isStaticHostingDeployment();
}

export async function fetchBackendJson<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
  options?: { forceRefresh?: boolean }
): Promise<T> {
  if (!isBackendApiExpected()) {
    throw new BackendApiUnavailableError();
  }

  const token = options?.forceRefresh
    ? await auth.currentUser?.getIdToken(true)
    : await auth.currentUser?.getIdToken();

  const headers: Record<string, string> = {
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, { ...init, headers });
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('text/html')) {
    throw new BackendApiUnavailableError(
      'مسارات /api/* غير متاحة على Firebase Hosting. شغّل خادم Express منفصلاً أو فعّل VITE_BACKEND_API_AVAILABLE.'
    );
  }

  const result = (await response.json().catch(() => ({}))) as T & { error?: string };

  if (!response.ok) {
    throw new Error(String((result as { error?: string }).error || 'فشلت العملية على الخادم.'));
  }

  return result;
}

export async function fetchBackendVoid(
  path: string,
  init: RequestInit = {},
  options?: { forceRefresh?: boolean }
): Promise<void> {
  await fetchBackendJson(path, init, options);
}
