import type { User } from '../../types';

export type SignatureType = 'typed' | 'drawn' | 'image' | 'none';

export interface PersonalSignatureFields {
  personalSignature?: string;
  signature?: string;
  signatureType?: SignatureType;
  signatureImageUrl?: string;
}

const GOVERNANCE_REQUIRED_ROLES = new Set([
  'Admin',
  'ExecutiveDirector',
  'AdministrativeDirector',
  'FinancialDirector',
  'BoardChairman',
  'ViceChairman',
  'SecretaryGeneral',
  'BoardMember'
]);

export function resolvePersonalSignature(source: PersonalSignatureFields | null | undefined): {
  type: SignatureType;
  text: string;
  imageUrl: string;
} {
  const type = (source?.signatureType || 'none') as SignatureType;
  const text = String(source?.personalSignature || source?.signature || '').trim();
  const imageUrl = String(source?.signatureImageUrl || '').trim();

  if (type === 'image' && imageUrl) {
    return { type: 'image', text, imageUrl };
  }
  if (type === 'drawn' && text.startsWith('data:image/')) {
    return { type: 'drawn', text, imageUrl: text };
  }
  if (type === 'typed' && text) {
    return { type: 'typed', text, imageUrl: '' };
  }
  if (text.startsWith('data:image/')) {
    return { type: 'drawn', text, imageUrl: text };
  }
  if (text) {
    return { type: 'typed', text, imageUrl: '' };
  }
  return { type: 'none', text: '', imageUrl: '' };
}

export function hasPersonalSignature(source: PersonalSignatureFields | null | undefined): boolean {
  const resolved = resolvePersonalSignature(source);
  return resolved.type !== 'none';
}

export function requiresMandatorySignatureSetup(user: User | null | undefined): boolean {
  if (!user || user.status !== 'Approved') return false;
  return GOVERNANCE_REQUIRED_ROLES.has(String(user.role || ''));
}

export function canSkipSignatureSetup(user: User | null | undefined): boolean {
  return !requiresMandatorySignatureSetup(user);
}

export function formatSignatureForApproval(
  source: PersonalSignatureFields | null | undefined,
  fallbackName?: string
): string {
  const resolved = resolvePersonalSignature(source);
  if (resolved.type === 'image' && resolved.imageUrl) return resolved.imageUrl;
  if (resolved.type === 'drawn' && resolved.text) return resolved.text;
  if (resolved.type === 'typed' && resolved.text) return resolved.text;
  if (fallbackName?.trim()) return fallbackName.trim();
  return '—';
}

export function isSignatureImageValue(value: string | undefined | null): boolean {
  const trimmed = String(value || '').trim();
  return trimmed.startsWith('data:image/') || /^https?:\/\//i.test(trimmed);
}

export function formatSignaturePrintHtml(
  value: string | undefined | null,
  options?: { maxHeight?: number; className?: string }
): string {
  const trimmed = String(value || '').trim();
  if (!trimmed || trimmed === '—' || trimmed === '---') {
    return '<span class="print-signature-placeholder">..........................</span>';
  }
  if (isSignatureImageValue(trimmed)) {
    const maxHeight = options?.maxHeight ?? 48;
    const className = options?.className || 'print-signature-image';
    return `<img src="${trimmed.replace(/"/g, '&quot;')}" alt="توقيع" class="${className}" style="max-height:${maxHeight}px;max-width:100%;object-fit:contain;" />`;
  }
  return `<span class="print-signature-typed" style="font-family:'Segoe Script','Traditional Arabic',cursive;font-size:14pt;color:#047857;">${escapeHtml(trimmed)}</span>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function findUserSignatureByUid(
  users: User[],
  uid?: string | null
): PersonalSignatureFields | null {
  if (!uid) return null;
  const match = users.find(item => item.uid === uid);
  return match || null;
}

export function findUserSignatureByName(
  users: User[],
  name?: string | null
): PersonalSignatureFields | null {
  const normalized = String(name || '').trim();
  if (!normalized) return null;
  const match = users.find(item => String(item.name || '').trim() === normalized);
  return match || null;
}
