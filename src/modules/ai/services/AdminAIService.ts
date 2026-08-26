import { auth } from '../../../firebase';
import { compactChatTurnForTransport } from '../../../../shared/ai-admin/conversation';
import type { AiAdminChatTurn, AiAdminQueryResponse } from '../../../../shared/ai-admin/types';
import { normalizeOrganizationId } from '../../admin/config/programsConfig';

export interface AdminAIQueryInput {
  /** Full conversation including the latest user message (preferred). */
  messages: AiAdminChatTurn[];
  organizationId?: string;
}

export const AdminAIService = {
  async query(input: AdminAIQueryInput): Promise<AiAdminQueryResponse> {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error('يجب تسجيل الدخول قبل استخدام المساعد الإداري.');
    }

    const messages = input.messages
      .filter(turn => turn.content.trim())
      .map(turn => compactChatTurnForTransport(turn))
      .slice(-10);

    if (messages.length === 0 || messages[messages.length - 1]?.role !== 'user') {
      throw new Error('يجب أن ينتهي سجل المحادثة برسالة من المستخدم.');
    }

    const rawOrgId = input.organizationId || localStorage.getItem('active_org_id') || undefined;
    const organizationId = rawOrgId
      ? normalizeOrganizationId(rawOrgId) || rawOrgId.trim()
      : undefined;

    const response = await fetch('/api/ai-admin-query', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        messages,
        ...(organizationId ? { organizationId } : {})
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const issues = Array.isArray(payload.issues)
        ? payload.issues.map((issue: { path?: string; message?: string }) =>
            [issue.path, issue.message].filter(Boolean).join(': ')
          )
        : [];
      const detail = issues.length ? `\n${issues.join('\n')}` : '';
      throw new Error(String(payload.error || 'تعذر معالجة استفسار المساعد الإداري.') + detail);
    }

    return payload as AiAdminQueryResponse;
  }
};