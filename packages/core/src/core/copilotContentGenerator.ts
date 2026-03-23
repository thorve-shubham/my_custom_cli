/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GenerateContentResponse,
  FinishReason,
  type Content,
  type CountTokensParameters,
  type CountTokensResponse,
  type EmbedContentParameters,
  type EmbedContentResponse,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type Part,
} from '@google/genai';
import { toContents } from '../code_assist/converter.js';
import { getCopilotToken } from '../code_assist/githubCopilotAuth.js';
import type { ContentGenerator } from './contentGenerator.js';
import type { Config } from '../config/config.js';
import { debugLogger } from '../utils/debugLogger.js';
import { FatalAuthenticationError } from '../utils/errors.js';
import type { LlmRole } from '../telemetry/llmRole.js';

const COPILOT_API_URL = 'https://api.githubcopilot.com/chat/completions';

// Headers required by the Copilot API to identify the client.
const COPILOT_EDITOR_HEADERS: Record<string, string> = {
  'Editor-Version': 'vscode/1.85.0',
  'Editor-Plugin-Version': 'copilot-chat/0.12.0',
  'Copilot-Integration-Id': 'vscode-chat',
  'Content-Type': 'application/json',
};

// ---------------------------------------------------------------------------
// OpenAI request/response types (Copilot uses OpenAI-compatible format)
// ---------------------------------------------------------------------------

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OpenAIToolCall[];
  tool_call_id?: string;
}

interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string; // JSON-encoded string
  };
}

interface OpenAITool {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: unknown;
  };
}

interface OpenAIRequest {
  model: string;
  messages: OpenAIMessage[];
  tools?: OpenAITool[];
  stream: boolean;
  temperature?: number;
  max_tokens?: number;
}

interface OpenAIResponse {
  choices: Array<{
    message: {
      role: string;
      content: string | null;
      tool_calls?: OpenAIToolCall[];
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIStreamChunk {
  choices: Array<{
    delta: {
      role?: string;
      content?: string | null;
      tool_calls?: Array<{
        index: number;
        id?: string;
        type?: string;
        function?: {
          name?: string;
          arguments?: string;
        };
      }>;
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// ---------------------------------------------------------------------------
// Request translation: Gemini format → OpenAI format
// ---------------------------------------------------------------------------

/**
 * Extracts a plain text string from a Gemini systemInstruction field,
 * which can be a Content object or a raw string.
 */
function extractSystemText(
  systemInstruction: GenerateContentConfig['systemInstruction'],
): string | undefined {
  if (!systemInstruction) return undefined;
  if (typeof systemInstruction === 'string') return systemInstruction;
  // It's a Content object
  const content = systemInstruction as Content;
  return (content.parts ?? [])
    .map((p) => (typeof p === 'string' ? p : (p as Part).text ?? ''))
    .join('');
}

/**
 * Translates a Gemini Contents array into an array of OpenAI messages.
 *
 * Key rules:
 * - model role → assistant role
 * - functionCall parts in a model turn → tool_calls on the assistant message
 * - functionResponse parts in a user turn → individual "tool" role messages
 * - IDs for tool calls are generated sequentially (call_0, call_1, …)
 *   and matched by position to their responses in the following user turn.
 */
function contentsToOpenAIMessages(contents: Content[]): OpenAIMessage[] {
  const messages: OpenAIMessage[] = [];
  // Stores the tool_call IDs assigned to the most recent model turn's function
  // calls, so that the immediately following user turn can reference them.
  let lastFunctionCallIds: string[] = [];
  let globalCallIndex = 0;

  for (const content of contents) {
    const parts: Part[] = (content.parts ?? []) as Part[];

    if (content.role === 'model') {
      const textParts = parts.filter((p) => p.text !== undefined);
      const funcCallParts = parts.filter((p) => p.functionCall !== undefined);

      // Assign sequential IDs to each function call in this model turn.
      lastFunctionCallIds = funcCallParts.map(
        () => `call_${globalCallIndex++}`,
      );

      const assistantMsg: OpenAIMessage = {
        role: 'assistant',
        content: textParts.map((p) => p.text ?? '').join('') || null,
      };

      if (funcCallParts.length > 0) {
        assistantMsg.tool_calls = funcCallParts.map((p, i) => ({
          id: lastFunctionCallIds[i],
          type: 'function' as const,
          function: {
            name: p.functionCall!.name ?? '',
            arguments: JSON.stringify(p.functionCall!.args ?? {}),
          },
        }));
      }

      messages.push(assistantMsg);
    } else {
      // user role
      const funcResponseParts = parts.filter(
        (p) => p.functionResponse !== undefined,
      );
      const textParts = parts.filter((p) => p.text !== undefined);

      // Each functionResponse becomes a separate "tool" message.
      // Matched to the preceding model turn's function calls by position.
      for (let i = 0; i < funcResponseParts.length; i++) {
        const fr = funcResponseParts[i].functionResponse!;
        messages.push({
          role: 'tool',
          tool_call_id: lastFunctionCallIds[i] ?? `call_unknown_${i}`,
          content: JSON.stringify(fr.response ?? {}),
        });
      }

      // Reset so the next user turn doesn't accidentally reuse stale IDs.
      if (funcResponseParts.length > 0) {
        lastFunctionCallIds = [];
      }

      const text = textParts.map((p) => p.text ?? '').join('');
      if (text) {
        messages.push({ role: 'user', content: text });
      }
    }
  }

  return messages;
}

/**
 * Builds the full OpenAI request body from a Gemini GenerateContentParameters.
 */
function buildOpenAIRequest(
  req: GenerateContentParameters,
  model: string,
  stream: boolean,
): OpenAIRequest {
  const contents = toContents(req.contents);
  const messages: OpenAIMessage[] = [];

  // System instruction comes first.
  const systemText = extractSystemText(req.config?.systemInstruction);
  if (systemText) {
    messages.push({ role: 'system', content: systemText });
  }

  messages.push(...contentsToOpenAIMessages(contents));

  const body: OpenAIRequest = { model, messages, stream };

  if (req.config?.temperature !== undefined) {
    body.temperature = req.config.temperature;
  }
  if (req.config?.maxOutputTokens !== undefined) {
    body.max_tokens = req.config.maxOutputTokens;
  }

  // Translate Gemini tool declarations to OpenAI tool definitions.
  const tools = req.config?.tools;
  if (tools && Array.isArray(tools) && tools.length > 0) {
    const openAITools: OpenAITool[] = [];
    for (const tool of tools) {
      if (
        tool &&
        typeof tool === 'object' &&
        'functionDeclarations' in tool &&
        Array.isArray(tool.functionDeclarations)
      ) {
        for (const fn of tool.functionDeclarations) {
          openAITools.push({
            type: 'function',
            function: {
              name: fn.name ?? '',
              description: fn.description,
              parameters: fn.parameters as unknown,
            },
          });
        }
      }
    }
    if (openAITools.length > 0) {
      body.tools = openAITools;
    }
  }

  return body;
}

// ---------------------------------------------------------------------------
// Response translation: OpenAI format → Gemini format
// ---------------------------------------------------------------------------

function openAIResponseToGemini(
  openAIResponse: OpenAIResponse,
): GenerateContentResponse {
  const out = new GenerateContentResponse();
  const choice = openAIResponse.choices?.[0];

  if (!choice) {
    out.candidates = [];
    return out;
  }

  const parts: Part[] = [];

  if (choice.message.content) {
    parts.push({ text: choice.message.content });
  }

  if (choice.message.tool_calls) {
    for (const tc of choice.message.tool_calls) {
      let args: Record<string, unknown> = {};
      try {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        args = JSON.parse(tc.function.arguments || '{}');
      } catch {
        debugLogger.warn(
          `Failed to parse tool call arguments for ${tc.function.name}`,
        );
      }
      parts.push({
        functionCall: {
          name: tc.function.name,
          args,
          id: tc.id,
        },
      });
    }
  }

  out.candidates = [
    {
      content: { role: 'model', parts },
      finishReason: FinishReason.STOP,
    },
  ];

  if (openAIResponse.usage) {
    out.usageMetadata = {
      promptTokenCount: openAIResponse.usage.prompt_tokens,
      candidatesTokenCount: openAIResponse.usage.completion_tokens,
      totalTokenCount: openAIResponse.usage.total_tokens,
    };
  }

  return out;
}

// ---------------------------------------------------------------------------
// CopilotContentGenerator
// ---------------------------------------------------------------------------

export class CopilotContentGenerator implements ContentGenerator {
  private readonly githubPat: string;
  private readonly model: string;

  constructor(githubPat: string, model: string) {
    this.githubPat = githubPat;
    this.model = model;
  }

  private async getAuthHeaders(): Promise<Record<string, string>> {
    const copilotToken = await getCopilotToken(this.githubPat);
    return {
      Authorization: `Bearer ${copilotToken}`,
      ...COPILOT_EDITOR_HEADERS,
    };
  }

  async generateContent(
    request: GenerateContentParameters,
    _userPromptId: string,
    _role: LlmRole,
  ): Promise<GenerateContentResponse> {
    const body = buildOpenAIRequest(request, this.model, false);
    const headers = await this.getAuthHeaders();

    let response: Response;
    try {
      response = await fetch(COPILOT_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new FatalAuthenticationError(
        `Failed to reach Copilot API: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(
        `Copilot API error: HTTP ${response.status} ${response.statusText}. ${text}`,
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const data: OpenAIResponse = await response.json();
    return openAIResponseToGemini(data);
  }

  async generateContentStream(
    request: GenerateContentParameters,
    _userPromptId: string,
    _role: LlmRole,
  ): Promise<AsyncGenerator<GenerateContentResponse>> {
    const body = buildOpenAIRequest(request, this.model, true);
    const headers = await this.getAuthHeaders();

    let response: Response;
    try {
      response = await fetch(COPILOT_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new FatalAuthenticationError(
        `Failed to reach Copilot API: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(
        `Copilot API error: HTTP ${response.status} ${response.statusText}. ${text}`,
      );
    }

    if (!response.body) {
      throw new Error('Copilot API returned no response body for streaming.');
    }

    return this.parseSSEStream(response.body);
  }

  private async *parseSSEStream(
    body: ReadableStream<Uint8Array>,
  ): AsyncGenerator<GenerateContentResponse> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    // Accumulate tool call arguments that arrive as streaming deltas.
    const toolCallAccumulator = new Map<
      number,
      { id: string; name: string; arguments: string }
    >();

    let finalUsage:
      | { prompt_tokens: number; completion_tokens: number; total_tokens: number }
      | undefined;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        // Keep the last (possibly incomplete) line in the buffer.
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;

          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') break;

          let chunk: OpenAIStreamChunk;
          try {
            chunk = JSON.parse(data) as OpenAIStreamChunk;
          } catch {
            continue;
          }

          if (chunk.usage) {
            finalUsage = chunk.usage;
          }

          const choice = chunk.choices?.[0];
          if (!choice) continue;

          const delta = choice.delta;

          // Yield text deltas immediately for responsive streaming output.
          if (delta.content) {
            const out = new GenerateContentResponse();
            out.candidates = [
              {
                content: {
                  role: 'model',
                  parts: [{ text: delta.content }],
                },
                finishReason: undefined,
              },
            ];
            yield out;
          }

          // Accumulate tool call fragments — arguments arrive piece by piece.
          if (delta.tool_calls) {
            for (const tc of delta.tool_calls) {
              const idx = tc.index ?? 0;
              if (!toolCallAccumulator.has(idx)) {
                toolCallAccumulator.set(idx, {
                  id: tc.id ?? '',
                  name: tc.function?.name ?? '',
                  arguments: '',
                });
              }
              const acc = toolCallAccumulator.get(idx)!;
              if (tc.id) acc.id = tc.id;
              if (tc.function?.name) acc.name = tc.function.name;
              if (tc.function?.arguments) acc.arguments += tc.function.arguments;
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    // Emit accumulated tool calls as the final chunk.
    if (toolCallAccumulator.size > 0) {
      const parts: Part[] = Array.from(toolCallAccumulator.entries())
        .sort(([a], [b]) => a - b)
        .map(([, tc]) => {
          let args: Record<string, unknown> = {};
          try {
            // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
            args = JSON.parse(tc.arguments || '{}');
          } catch {
            debugLogger.warn(
              `Failed to parse streamed tool call arguments for ${tc.name}`,
            );
          }
          return {
            functionCall: { name: tc.name, args, id: tc.id },
          };
        });

      const out = new GenerateContentResponse();
      out.candidates = [
        {
          content: { role: 'model', parts },
          finishReason: FinishReason.STOP,
        },
      ];
      if (finalUsage) {
        out.usageMetadata = {
          promptTokenCount: finalUsage.prompt_tokens,
          candidatesTokenCount: finalUsage.completion_tokens,
          totalTokenCount: finalUsage.total_tokens,
        };
      }
      yield out;
    }
  }

  async countTokens(
    request: CountTokensParameters,
  ): Promise<CountTokensResponse> {
    // Copilot has no token counting endpoint. Approximate using character count.
    const text = JSON.stringify(request.contents ?? '');
    return { totalTokens: Math.ceil(text.length / 4) };
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async embedContent(
    _request: EmbedContentParameters,
  ): Promise<EmbedContentResponse> {
    throw new Error(
      'embedContent is not supported with GitHub Copilot auth.',
    );
  }
}

/**
 * Factory function — mirrors the pattern used by createCodeAssistContentGenerator.
 */
export async function createCopilotContentGenerator(
  _config: Config,
): Promise<ContentGenerator> {
  const githubPat = process.env['GITHUB_TOKEN'];
  if (!githubPat) {
    throw new FatalAuthenticationError(
      'GITHUB_TOKEN environment variable is required for GitHub Copilot auth.',
    );
  }

  const model = process.env['COPILOT_MODEL'] ?? 'gpt-4o';
  debugLogger.log(`CopilotContentGenerator: using model "${model}"`);

  // Eagerly validate the PAT by fetching the Copilot token now.
  // This surfaces auth errors at startup rather than on the first request.
  await getCopilotToken(githubPat);

  return new CopilotContentGenerator(githubPat, model);
}
