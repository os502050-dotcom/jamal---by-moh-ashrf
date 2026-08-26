/** Extract committee notes when present on an aid request document. */
export function extractCommitteeNotes(data: Record<string, unknown>): string | null {
  const notes = typeof data.committeeNotes === 'string' ? data.committeeNotes.trim() : '';
  return notes || null;
}

function readTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export function isRejectedAidStatus(status: string): boolean {
  return /rejected|مرفوض/i.test(status);
}

/**
 * Explicit rejection reason — only when status is Rejected.
 * Sources (in order): rejectionReason → workflow/timeline comments on rejection transition.
 */
export function extractRejectionReason(
  data: Record<string, unknown>,
  requestStatus: string
): string | null {
  if (!isRejectedAidStatus(requestStatus)) return null;

  const direct = readTrimmedString(data.rejectionReason);
  if (direct) return direct;

  const workflowHistory = Array.isArray(data.workflowHistory) ? data.workflowHistory : [];
  for (let i = workflowHistory.length - 1; i >= 0; i -= 1) {
    const entry = workflowHistory[i];
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const toStatus = String(record.toStatus || record.toState || '');
    if (!isRejectedAidStatus(toStatus)) continue;
    const fromWorkflow =
      readTrimmedString(record.rejectionReason) ||
      readTrimmedString(record.comments) ||
      readTrimmedString(record.notes);
    if (fromWorkflow) return fromWorkflow;
  }

  const timeline = Array.isArray(data.timeline) ? data.timeline : [];
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const entry = timeline[i];
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const toStatus = String(record.toStatus || record.toState || '');
    if (!isRejectedAidStatus(toStatus)) continue;
    const fromTimeline = readTrimmedString(record.notes) || readTrimmedString(record.comments);
    if (fromTimeline) return fromTimeline;
  }

  const committeeDecision = readTrimmedString(data.committeeDecision);
  if (committeeDecision && isRejectedAidStatus(committeeDecision)) {
    return committeeDecision;
  }

  return null;
}
