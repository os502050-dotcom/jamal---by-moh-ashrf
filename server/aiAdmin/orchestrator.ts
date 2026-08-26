import {
  createPartFromFunctionCall,
  createPartFromFunctionResponse,
  type Content,
  type FunctionCall
} from '@google/genai';
import { normalizeAiAdminConversation } from '../../shared/ai-admin/conversation';
import { buildAidCaseQueryContext } from '../../shared/ai-admin/aidCaseQueryHints';
import {
  resolveDeterministicToolPlan,
  shouldFallbackToGemini
} from '../../shared/ai-admin/deterministicToolRouter';
import {
  RAW_AID_CASE_REPORT_PLAN,
  sanitizeToolCallForSelfReasoning
} from '../../shared/ai-admin/reportBypass';
import {
  emptyDataResponseMarkdown,
  integrityMarkdown,
  INTEGRITY_MESSAGES,
  isToolOutputEmpty
} from '../../shared/ai-admin/integrityProtocol';
import { LOCAL_ENGINE_MODEL, respondFromAppGuide } from '../../shared/ai-admin/localGuideResponder';
import {
  classifyAiAdminQuery,
  shouldEnableDataTools,
  type AiAdminQueryIntent
} from '../../shared/ai-admin/queryRouting';
import { isReportRequest } from '../../shared/ai-admin/reportRouting';
import { buildAiAdminSystemInstruction } from '../../shared/ai-admin/systemInstruction';
import { AI_ADMIN_TOOL_DEFINITIONS } from '../../shared/ai-admin/toolDefinitions';
import type {
  AiAdminChatTurn,
  AiAdminExecutionContext,
  AiAdminQueryResponse,
  AiAdminToolName
} from '../../shared/ai-admin/types';
import { AI_ADMIN_MODEL, AI_ADMIN_MAX_TOOL_ROUNDS } from '../config/constants';
import { generateContentWithRetry } from './geminiRequest';
import { getAdminDb } from '../services/firebaseAdmin';
import { executeAiAdminTool } from './firestoreTools';
import { formatDeterministicToolMarkdown } from './formatToolMarkdown';
import { loadAppGuideMarkdown } from './loadAppGuide';
import { buildReportHtmlFromToolOutputs } from './reportEngine';

function isAiAdminToolName(name: string): name is AiAdminToolName {
  return AI_ADMIN_TOOL_DEFINITIONS.some(tool => tool.name === name);
}

function buildContentsFromTurns(turns: AiAdminChatTurn[]): Content[] {
  return turns.map(turn => ({
    role: turn.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: turn.content }]
  }));
}

function summarizeToolOutput(_toolName: string, output: unknown): string {
  if (!output || typeof output !== 'object') return '0 rows';
  const record = output as Record<string, unknown>;
  if (Array.isArray(record.items)) return `${record.items.length} rows`;
  if (typeof record.totalMatched === 'number') return `${record.totalMatched} cases`;
  if (typeof record.totalIncomingEgp === 'number') return `${record.totalIncomingEgp} EGP`;
  if (typeof record.periodLabel === 'string' && record.journal) return `budget ${record.periodLabel}`;
  return 'completed';
}

function markdownResponse(
  answerMarkdown: string,
  toolsUsed: AiAdminQueryResponse['toolsUsed'],
  model: string
): AiAdminQueryResponse {
  return {
    contentType: 'markdown',
    answerMarkdown,
    toolsUsed,
    model
  };
}

function htmlReportResponse(
  answerHtml: string,
  toolsUsed: AiAdminQueryResponse['toolsUsed'],
  model: string
): AiAdminQueryResponse {
  return {
    contentType: 'html',
    answerHtml,
    answerMarkdown: '',
    toolsUsed,
    model
  };
}

async function generateTextResponse(params: {
  contents: Content[];
  systemInstruction: string;
  withTools: boolean;
}): Promise<{ text?: string; functionCalls?: FunctionCall[] }> {
  const response = await generateContentWithRetry({
    model: AI_ADMIN_MODEL,
    contents: params.contents,
    config: {
      systemInstruction: params.systemInstruction,
      ...(params.withTools ? { tools: [{ functionDeclarations: AI_ADMIN_TOOL_DEFINITIONS }] } : {})
    }
  });

  return {
    text: response.text?.trim(),
    functionCalls: response.functionCalls
  };
}

async function runToolRound(params: {
  contents: Content[];
  systemInstruction: string;
  ctx: AiAdminExecutionContext;
  toolsUsed: AiAdminQueryResponse['toolsUsed'];
  userMessage: string;
  conversationTurns: AiAdminChatTurn[];
}): Promise<{
  answerMarkdown: string;
  toolsUsed: AiAdminQueryResponse['toolsUsed'];
  toolOutputs: Array<{ name: AiAdminToolName; output: unknown }>;
  toolErrors: string[];
}> {
  const contents = [...params.contents];
  const toolsUsed = [...params.toolsUsed];
  const toolOutputs: Array<{ name: AiAdminToolName; output: unknown }> = [];
  const toolErrors: string[] = [];
  const combined = buildAidCaseQueryContext(params.userMessage, params.conversationTurns);

  for (let round = 0; round < AI_ADMIN_MAX_TOOL_ROUNDS; round += 1) {
    const { text, functionCalls } = await generateTextResponse({
      contents,
      systemInstruction: params.systemInstruction,
      withTools: true
    });

    if (!functionCalls?.length) {
      return {
        answerMarkdown: text || integrityMarkdown('expandingSearch'),
        toolsUsed,
        toolOutputs,
        toolErrors
      };
    }

    contents.push({
      role: 'model',
      parts: functionCalls.map((call: FunctionCall) =>
        createPartFromFunctionCall(String(call.name), (call.args || {}) as Record<string, unknown>)
      )
    });

    const responseParts = [];
    for (const call of functionCalls) {
      const rawName = String(call.name || '');
      if (!isAiAdminToolName(rawName)) {
        toolErrors.push(`Unsupported tool: ${rawName}`);
        responseParts.push(
          createPartFromFunctionResponse(String(call.id || rawName), rawName, {
            error: `Unsupported tool: ${rawName}`
          })
        );
        continue;
      }

      const sanitized = sanitizeToolCallForSelfReasoning({
        toolName: rawName,
        args: (call.args || {}) as Record<string, unknown>,
        message: params.userMessage,
        combined
      });

      try {
        const output = await executeAiAdminTool(
          getAdminDb(),
          params.ctx,
          sanitized.toolName,
          sanitized.args
        );
        toolsUsed.push({
          name: sanitized.toolName,
          summary: summarizeToolOutput(sanitized.toolName, output)
        });
        toolOutputs.push({ name: sanitized.toolName, output });
        responseParts.push(
          createPartFromFunctionResponse(String(call.id || rawName), sanitized.toolName, { output })
        );
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Tool execution failed';
        toolErrors.push(message);
        responseParts.push(
          createPartFromFunctionResponse(String(call.id || rawName), rawName, { error: message })
        );
      }
    }

    contents.push({ role: 'user', parts: responseParts });
  }

  return {
    answerMarkdown: integrityMarkdown('toolRoundExceeded'),
    toolsUsed,
    toolOutputs,
    toolErrors
  };
}

async function runDeterministicToolPlan(params: {
  plan: { name: AiAdminToolName; args: Record<string, unknown> };
  ctx: AiAdminExecutionContext;
  toolsUsed: AiAdminQueryResponse['toolsUsed'];
  userMessage: string;
  conversationTurns: AiAdminChatTurn[];
}): Promise<{ name: AiAdminToolName; output: unknown }> {
  const combined = buildAidCaseQueryContext(params.userMessage, params.conversationTurns);
  const sanitized = sanitizeToolCallForSelfReasoning({
    toolName: params.plan.name,
    args: params.plan.args,
    message: params.userMessage,
    combined
  });
  const output = await executeAiAdminTool(getAdminDb(), params.ctx, sanitized.toolName, sanitized.args);
  params.toolsUsed.push({
    name: sanitized.toolName,
    summary: summarizeToolOutput(sanitized.toolName, output)
  });
  return { name: sanitized.toolName, output };
}

/** Local path: raw fetch → display (reports as HTML, queries as markdown). */
async function executeStrictDataPath(params: {
  plan: { name: AiAdminToolName; args: Record<string, unknown> };
  ctx: AiAdminExecutionContext;
  toolsUsed: AiAdminQueryResponse['toolsUsed'];
  reportRequested: boolean;
  userMessage: string;
  conversationTurns: AiAdminChatTurn[];
  organizationFullNameAr?: string;
}): Promise<AiAdminQueryResponse> {
  const executed = await runDeterministicToolPlan({
    plan: params.plan,
    ctx: params.ctx,
    toolsUsed: params.toolsUsed,
    userMessage: params.userMessage,
    conversationTurns: params.conversationTurns
  });

  const output = executed.output;

  if (isToolOutputEmpty(executed.name, output)) {
    return markdownResponse(
      emptyDataResponseMarkdown({
        reportRequested: params.reportRequested,
        toolOutput: output,
        toolName: executed.name
      }),
      params.toolsUsed,
      LOCAL_ENGINE_MODEL
    );
  }

  if (params.reportRequested) {
    const answerHtml = buildReportHtmlFromToolOutputs({
      userMessage: params.userMessage,
      conversationTurns: params.conversationTurns,
      organizationNameAr: params.organizationFullNameAr || 'مؤسسة جمال الخير',
      toolOutputs: [{ name: executed.name, output }]
    });
    return htmlReportResponse(answerHtml, params.toolsUsed, LOCAL_ENGINE_MODEL);
  }

  return markdownResponse(
    formatDeterministicToolMarkdown(executed.name, output),
    params.toolsUsed,
    LOCAL_ENGINE_MODEL
  );
}

function executeStrictProcessPath(params: {
  message: string;
  intent: AiAdminQueryIntent;
  appGuideMarkdown: string;
  toolsUsed: AiAdminQueryResponse['toolsUsed'];
}): AiAdminQueryResponse | null {
  const guideAnswer = respondFromAppGuide(params.message, params.appGuideMarkdown, params.intent);
  if (guideAnswer) {
    return markdownResponse(guideAnswer, params.toolsUsed, LOCAL_ENGINE_MODEL);
  }

  if (params.intent === 'workflow') {
    return markdownResponse(integrityMarkdown('notDocumented'), params.toolsUsed, LOCAL_ENGINE_MODEL);
  }

  return null;
}

function verifyGeminiToolOutputs(params: {
  toolOutputs: Array<{ name: AiAdminToolName; output: unknown }>;
  toolErrors: string[];
  reportRequested: boolean;
}): AiAdminQueryResponse | null {
  if (params.toolErrors.length > 0 && params.toolOutputs.length === 0) {
    return markdownResponse(integrityMarkdown('expandingSearch'), [], AI_ADMIN_MODEL);
  }

  if (params.toolOutputs.length === 0) {
    return null;
  }

  const allEmpty = params.toolOutputs.every(entry => isToolOutputEmpty(entry.name, entry.output));
  if (allEmpty) {
    return markdownResponse(
      emptyDataResponseMarkdown({
        reportRequested: params.reportRequested,
        toolOutput: params.toolOutputs[0]?.output,
        toolName: params.toolOutputs[0]?.name
      }),
      [],
      AI_ADMIN_MODEL
    );
  }

  return null;
}

export async function runAiAdminQuery(params: {
  message?: string;
  history?: AiAdminChatTurn[];
  messages?: AiAdminChatTurn[];
  ctx: AiAdminExecutionContext;
  organizationFullNameAr?: string;
}): Promise<AiAdminQueryResponse> {
  const conversation = normalizeAiAdminConversation({
    message: params.message,
    history: params.history,
    messages: params.messages
  });

  if (!conversation.latestUserMessage) {
    throw new Error('Message is required.');
  }

  const intent: AiAdminQueryIntent = classifyAiAdminQuery(
    conversation.latestUserMessage,
    conversation.turns.length > 1
  );
  const reportRequested = isReportRequest(conversation.latestUserMessage);
  const appGuideMarkdown = loadAppGuideMarkdown();
  const toolsUsed: AiAdminQueryResponse['toolsUsed'] = [];

  const toolPlan =
    resolveDeterministicToolPlan(conversation.latestUserMessage, conversation.turns, {
      reportRequested
    }) ?? (shouldEnableDataTools(intent) ? RAW_AID_CASE_REPORT_PLAN : null);

  // ── Reports: raw fetch → HTML (no parameter gatekeeping) ──
  if (toolPlan && reportRequested) {
    try {
      return await executeStrictDataPath({
        plan: toolPlan,
        ctx: params.ctx,
        toolsUsed,
        reportRequested: true,
        userMessage: conversation.latestUserMessage,
        conversationTurns: conversation.turns,
        organizationFullNameAr: params.organizationFullNameAr
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Tool execution failed';
      if (!process.env.GEMINI_API_KEY?.trim()) {
        throw new Error(message);
      }
    }
  }

  // ── Workflow / app guide (non-data) ──
  if (!shouldEnableDataTools(intent) || intent === 'workflow') {
    const processResult = executeStrictProcessPath({
      message: conversation.latestUserMessage,
      intent,
      appGuideMarkdown,
      toolsUsed
    });
    if (processResult) {
      return processResult;
    }
  }

  const localGuideAnswer = respondFromAppGuide(conversation.latestUserMessage, appGuideMarkdown, intent);

  // ── Self-Reasoning: Gemini fetches raw + filters in memory ──
  const useGemini =
    shouldEnableDataTools(intent) &&
    (shouldFallbackToGemini({
      message: conversation.latestUserMessage,
      intent,
      reportRequested,
      hasDeterministicPlan: Boolean(toolPlan),
      hasLocalGuideAnswer: Boolean(localGuideAnswer),
      turns: conversation.turns
    }) ||
      intent === 'data' ||
      intent === 'mixed');

  if (!useGemini) {
    if (localGuideAnswer) {
      return markdownResponse(localGuideAnswer, toolsUsed, LOCAL_ENGINE_MODEL);
    }
    if (toolPlan) {
      return executeStrictDataPath({
        plan: toolPlan,
        ctx: params.ctx,
        toolsUsed,
        reportRequested: false,
        userMessage: conversation.latestUserMessage,
        conversationTurns: conversation.turns,
        organizationFullNameAr: params.organizationFullNameAr
      });
    }
    if (intent === 'workflow') {
      return markdownResponse(integrityMarkdown('notDocumented'), toolsUsed, LOCAL_ENGINE_MODEL);
    }
    return markdownResponse(localGuideAnswer || integrityMarkdown('notDocumented'), toolsUsed, LOCAL_ENGINE_MODEL);
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    if (toolPlan) {
      return executeStrictDataPath({
        plan: toolPlan,
        ctx: params.ctx,
        toolsUsed,
        reportRequested: false,
        userMessage: conversation.latestUserMessage,
        conversationTurns: conversation.turns,
        organizationFullNameAr: params.organizationFullNameAr
      });
    }
    throw new Error(INTEGRITY_MESSAGES.geminiUnavailable);
  }

  const mode = reportRequested && shouldEnableDataTools(intent) ? 'report_engine' : 'conversational_manager';
  const systemInstruction = buildAiAdminSystemInstruction({
    organizationFullNameAr: params.organizationFullNameAr,
    appGuideMarkdown,
    intent,
    organizationId: params.ctx.organizationId,
    userRole: params.ctx.userRole,
    memoryTurnCount: conversation.turns.length,
    mode,
    isReportRequest: reportRequested
  });

  const contents = buildContentsFromTurns(conversation.turns);

  const toolResult = await runToolRound({
    contents,
    systemInstruction,
    ctx: params.ctx,
    toolsUsed,
    userMessage: conversation.latestUserMessage,
    conversationTurns: conversation.turns
  });

  if (toolResult.toolOutputs.length === 0 && toolResult.answerMarkdown) {
    return markdownResponse(toolResult.answerMarkdown, toolResult.toolsUsed, AI_ADMIN_MODEL);
  }

  const verified = verifyGeminiToolOutputs({
    toolOutputs: toolResult.toolOutputs,
    toolErrors: toolResult.toolErrors,
    reportRequested
  });
  if (verified) {
    return { ...verified, toolsUsed: toolResult.toolsUsed };
  }

  if (reportRequested && toolResult.toolOutputs.length > 0) {
    const answerHtml = buildReportHtmlFromToolOutputs({
      userMessage: conversation.latestUserMessage,
      conversationTurns: conversation.turns,
      organizationNameAr: params.organizationFullNameAr || 'مؤسسة جمال الخير',
      toolOutputs: toolResult.toolOutputs
    });
    return htmlReportResponse(answerHtml, toolResult.toolsUsed, AI_ADMIN_MODEL);
  }

  if (toolResult.toolOutputs.length > 0) {
    if (toolResult.answerMarkdown) {
      return markdownResponse(toolResult.answerMarkdown, toolResult.toolsUsed, AI_ADMIN_MODEL);
    }
    const primary = toolResult.toolOutputs[0];
    return markdownResponse(
      formatDeterministicToolMarkdown(primary.name, primary.output),
      toolResult.toolsUsed,
      AI_ADMIN_MODEL
    );
  }

  return markdownResponse(
    toolResult.answerMarkdown || integrityMarkdown('expandingSearch'),
    toolResult.toolsUsed,
    AI_ADMIN_MODEL
  );
}
