export type SignatureType = 'typed' | 'drawn' | 'image' | 'none';

export function resolveActorSignatureForApproval(actorData: Record<string, unknown>): string {
  const type = String(actorData.signatureType || '').trim() as SignatureType;
  const imageUrl = String(actorData.signatureImageUrl || '').trim();
  const personal = String(actorData.personalSignature || actorData.signature || '').trim();
  const name = String(actorData.name || '').trim();

  if (type === 'image' && imageUrl) return imageUrl;
  if (type === 'drawn' && personal.startsWith('data:image/')) return personal;
  if (type === 'typed' && personal) return personal;
  if (personal.startsWith('data:image/')) return personal;
  if (personal) return personal;
  if (name) return name;
  return '—';
}
