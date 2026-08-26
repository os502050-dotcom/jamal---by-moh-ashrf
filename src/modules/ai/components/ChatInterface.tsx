import * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Bot, Loader2, RotateCcw, Send, Sparkles, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import type { AiAdminChatTurn } from '../../../../shared/ai-admin/types';
import { AdminAIService } from '../services/AdminAIService';
import { AdminReportMessage, extractReportTitleFromHtml, isHtmlReportContent } from './AdminReportMessage';
import { AdminWelcomeMessage } from './AdminWelcomeMessage';

export interface ChatInterfaceProps {
  organizationId?: string;
  className?: string;
}

type ChatMessage = AiAdminChatTurn & {
  id: string;
  contentType?: 'html' | 'markdown';
};

const MARKDOWN_PROSE =
  'prose prose-sm max-w-none prose-headings:mb-2 prose-headings:font-black prose-p:my-2 prose-p:font-medium prose-li:my-0.5 prose-li:font-medium prose-strong:text-slate-900';

export function ChatInterface({ organizationId, className = '' }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior, block: 'end' });
    });
  }, []);

  useEffect(() => {
    scrollToBottom(messages.length <= 1 ? 'auto' : 'smooth');
  }, [messages, loading, scrollToBottom]);

  const clearChat = () => {
    setMessages([]);
    setInput('');
  };

  const submitMessage = async (rawMessage: string) => {
    const message = rawMessage.trim();
    if (!message || loading) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: message,
      contentType: 'markdown'
    };

    const outboundThread: AiAdminChatTurn[] = [...messages, userMessage]
      .slice(-10)
      .map(({ role, content }) => ({ role, content }));

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      const result = await AdminAIService.query({
        messages: outboundThread,
        organizationId
      });

      const isHtml = result.contentType === 'html' && Boolean(result.answerHtml);
      setMessages(prev => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: isHtml ? result.answerHtml! : result.answerMarkdown,
          contentType: isHtml ? 'html' : 'markdown'
        }
      ]);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'حدث خطأ غير متوقع';
      toast.error(errorMessage);
      setMessages(prev => [
        ...prev,
        {
          id: `assistant-error-${Date.now()}`,
          role: 'assistant',
          content: `**تعذر إكمال الطلب:** ${errorMessage}`,
          contentType: 'markdown'
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`admin-assistant-panel flex h-[min(720px,calc(100vh-12rem))] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm ${className}`}
      dir="rtl"
    >
      <div className="border-b border-slate-100 bg-gradient-to-l from-emerald-50 to-white px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">نظام التقارير الإدارية</h3>
              <p className="text-[11px] font-bold text-slate-500">
                Procedures • Reports • Governance
              </p>
            </div>
          </div>
          {messages.length > 0 ? (
            <button
              type="button"
              onClick={clearChat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px] font-black text-slate-600 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              محادثة جديدة
            </button>
          ) : null}
        </div>
      </div>

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5">
        {messages.length === 0 ? (
          <AdminWelcomeMessage onStarterPrompt={prompt => void submitMessage(prompt)} />
        ) : null}

        {messages.map(message => {
          const isUser = message.role === 'user';
          const showHtml =
            !isUser &&
            (message.contentType === 'html' || isHtmlReportContent(message.content, message.contentType));

          return (
            <div
              key={message.id}
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  isUser ? 'bg-slate-900 text-white' : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {isUser ? <UserRound className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap font-bold">{message.content}</p>
                ) : showHtml ? (
                  <AdminReportMessage
                    html={message.content}
                    reportTitle={extractReportTitleFromHtml(message.content)}
                  />
                ) : (
                  <div className={MARKDOWN_PROSE}>
                    <ReactMarkdown>{message.content}</ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {loading ? (
          <div className="flex items-center gap-2 text-xs font-black text-emerald-700">
            <Loader2 className="h-4 w-4 animate-spin" />
            جاري إعداد التقرير...
          </div>
        ) : null}
        <div ref={bottomRef} aria-hidden="true" className="h-px shrink-0" />
      </div>

      <form
        className="border-t border-slate-100 bg-white p-4"
        onSubmit={event => {
          event.preventDefault();
          void submitMessage(input);
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={event => setInput(event.target.value)}
            rows={2}
            placeholder="اكتب طلب التقرير أو استفسارك الإداري..."
            className="min-h-[52px] flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-emerald-400 focus:bg-white"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-[52px] items-center justify-center rounded-2xl bg-emerald-600 px-4 text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          </button>
        </div>
      </form>
    </div>
  );
}
