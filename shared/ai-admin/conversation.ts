import type { AiAdminChatTurn } from './types';

export const AI_ADMIN_MAX_MEMORY_TURNS = 10;
export const AI_ADMIN_MAX_TURN_CONTENT_CHARS = 8_000;

const HTML_REPORT_PLACEHOLDER = '[تقرير إداري — تم إنشاؤه في المحادثة السابقة]';

function isHtmlReportTurnContent(content: string): boolean {
  const trimmed = content.trim().toLowerCase();
  return trimmed.startsWith('<div class="admin-ai-report"') || trimmed.includes('class="admin-ai-report');
}

function extractReportTitleFromHtml(html: string): string | undefined {
  const match = html.match(/class="report-title"[^>]*>([^<]+)/i);
  return match?.[1]?.trim();
}

/** Strip bulky HTML reports before API transport / Gemini context. */
export function compactChatTurnForTransport(turn: AiAdminChatTurn): AiAdminChatTurn {
  let content = turn.content.trim();
  if (turn.role === 'assistant' && isHtmlReportTurnContent(content)) {
    const title = extractReportTitleFromHtml(content);
    content = title ? `[تقرير إداري: ${title}]` : HTML_REPORT_PLACEHOLDER;
  }
  if (content.length > AI_ADMIN_MAX_TURN_CONTENT_CHARS) {
    content = `${content.slice(0, AI_ADMIN_MAX_TURN_CONTENT_CHARS - 1)}…`;
  }
  return { role: turn.role, content };
}

export interface NormalizedAiAdminConversation {
  /** Last N turns sent to Gemini (includes latest user message). */
  turns: AiAdminChatTurn[];
  /** Text of the latest user utterance driving this request. */
  latestUserMessage: string;
}

function isValidTurn(turn: unknown): turn is AiAdminChatTurn {
  if (!turn || typeof turn !== 'object') return false;
  const record = turn as AiAdminChatTurn;
  return (
    (record.role === 'user' || record.role === 'assistant') &&
    typeof record.content === 'string' &&
    record.content.trim().length > 0
  );
}

/** Normalize API payload into a bounded conversation window. */
export function normalizeAiAdminConversation(input: {
  message?: string;
  history?: AiAdminChatTurn[];
  messages?: AiAdminChatTurn[];
}): NormalizedAiAdminConversation {
  if (input.messages?.length) {
    const valid = input.messages.filter(isValidTurn).map(compactChatTurnForTransport);
    const turns = valid.slice(-AI_ADMIN_MAX_MEMORY_TURNS);
    const lastUser = [...turns].reverse().find(turn => turn.role === 'user');
    return {
      turns,
      latestUserMessage: lastUser?.content.trim() || turns[turns.length - 1]?.content.trim() || ''
    };
  }

  const history = (input.history || []).filter(isValidTurn).map(compactChatTurnForTransport);
  const message = (input.message || '').trim();
  const turns = message
    ? [...history, compactChatTurnForTransport({ role: 'user' as const, content: message })].slice(
        -AI_ADMIN_MAX_MEMORY_TURNS
      )
    : history.slice(-AI_ADMIN_MAX_MEMORY_TURNS);

  return {
    turns,
    latestUserMessage: message || [...turns].reverse().find(t => t.role === 'user')?.content.trim() || ''
  };
}
