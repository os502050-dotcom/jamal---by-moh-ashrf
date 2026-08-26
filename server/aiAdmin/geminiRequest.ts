import type { GenerateContentParameters } from '@google/genai';
import { getGeminiClient } from '../services/gemini';

const MAX_RETRIES = 2;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function extractRetryDelayMs(error: unknown): number | null {
  const text = error instanceof Error ? error.message : String(error);
  const match = text.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (match) return Math.ceil(Number(match[1]) * 1000);
  return null;
}

export function isGeminiQuotaError(error: unknown): boolean {
  const text = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    text.includes('429') ||
    text.includes('resource_exhausted') ||
    text.includes('quota exceeded') ||
    text.includes('exceeded your current quota')
  );
}

export function toGeminiQuotaMessageAr(): string {
  return (
    'تم تجاوز حد استخدام Gemini API (الخطة المجانية ~20 طلب/يوم للنموذج). ' +
    'انتظر دقيقة ثم أعد المحاولة، أو رقِّ مفتاح API في Google AI Studio، ' +
    'أو عيّن `GEMINI_ADMIN_MODEL=gemini-2.0-flash` في `.env`.'
  );
}

export async function generateContentWithRetry(params: GenerateContentParameters) {
  const ai = getGeminiClient();
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await ai.models.generateContent(params);
    } catch (error: unknown) {
      lastError = error;
      if (!isGeminiQuotaError(error) || attempt >= MAX_RETRIES) break;
      const delayMs = extractRetryDelayMs(error) ?? (attempt + 1) * 8_000;
      await sleep(Math.min(delayMs, 45_000));
    }
  }

  if (isGeminiQuotaError(lastError)) {
    throw new Error(toGeminiQuotaMessageAr());
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
