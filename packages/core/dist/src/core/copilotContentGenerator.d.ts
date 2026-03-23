/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { GenerateContentResponse, type CountTokensParameters, type CountTokensResponse, type EmbedContentParameters, type EmbedContentResponse, type GenerateContentParameters } from '@google/genai';
import type { ContentGenerator } from './contentGenerator.js';
import type { Config } from '../config/config.js';
import type { LlmRole } from '../telemetry/llmRole.js';
export declare class CopilotContentGenerator implements ContentGenerator {
    private readonly githubPat;
    private readonly model;
    constructor(githubPat: string, model: string);
    private getAuthHeaders;
    generateContent(request: GenerateContentParameters, _userPromptId: string, _role: LlmRole): Promise<GenerateContentResponse>;
    generateContentStream(request: GenerateContentParameters, _userPromptId: string, _role: LlmRole): Promise<AsyncGenerator<GenerateContentResponse>>;
    private parseSSEStream;
    countTokens(request: CountTokensParameters): Promise<CountTokensResponse>;
    embedContent(_request: EmbedContentParameters): Promise<EmbedContentResponse>;
}
/**
 * Factory function — mirrors the pattern used by createCodeAssistContentGenerator.
 */
export declare function createCopilotContentGenerator(_config: Config): Promise<ContentGenerator>;
