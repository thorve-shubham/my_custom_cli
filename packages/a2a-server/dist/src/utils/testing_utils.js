/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import * as path from 'node:path';
import { ApprovalMode, DEFAULT_GEMINI_MODEL, DEFAULT_TRUNCATE_TOOL_OUTPUT_THRESHOLD, GeminiClient, HookSystem, PolicyDecision, tmpdir, NoopSandboxManager, } from '@google/gemini-cli-core';
import { createMockMessageBus } from '@google/gemini-cli-core/src/test-utils/mock-message-bus.js';
import { expect, vi } from 'vitest';
export function createMockConfig(overrides = {}) {
    const tmpDir = tmpdir();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const mockConfig = {
        get config() {
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            return this;
        },
        get toolRegistry() {
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            const config = this;
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            return config.getToolRegistry?.();
        },
        get messageBus() {
            return (
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            this.getMessageBus?.());
        },
        get geminiClient() {
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            const config = this;
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            return config.getGeminiClient?.();
        },
        getToolRegistry: vi.fn().mockReturnValue({
            getTool: vi.fn(),
            getAllToolNames: vi.fn().mockReturnValue([]),
            getAllTools: vi.fn().mockReturnValue([]),
            getToolsByServer: vi.fn().mockReturnValue([]),
        }),
        getApprovalMode: vi.fn().mockReturnValue(ApprovalMode.DEFAULT),
        getIdeMode: vi.fn().mockReturnValue(false),
        isInteractive: () => true,
        getAllowedTools: vi.fn().mockReturnValue([]),
        getWorkspaceContext: vi.fn().mockReturnValue({
            isPathWithinWorkspace: () => true,
        }),
        getTargetDir: () => tmpDir,
        getCheckpointingEnabled: vi.fn().mockReturnValue(false),
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
        storage: {
            getProjectTempDir: () => tmpDir,
            getProjectTempCheckpointsDir: () => path.join(tmpDir, 'checkpoints'),
        },
        getTruncateToolOutputThreshold: () => DEFAULT_TRUNCATE_TOOL_OUTPUT_THRESHOLD,
        getActiveModel: vi.fn().mockReturnValue(DEFAULT_GEMINI_MODEL),
        getDebugMode: vi.fn().mockReturnValue(false),
        getContentGeneratorConfig: vi.fn().mockReturnValue({ model: 'gemini-pro' }),
        getModel: vi.fn().mockReturnValue('gemini-pro'),
        getUsageStatisticsEnabled: vi.fn().mockReturnValue(false),
        setFallbackModelHandler: vi.fn(),
        initialize: vi.fn().mockResolvedValue(undefined),
        getProxy: vi.fn().mockReturnValue(undefined),
        getHistory: vi.fn().mockReturnValue([]),
        getEmbeddingModel: vi.fn().mockReturnValue('text-embedding-004'),
        getSessionId: vi.fn().mockReturnValue('test-session-id'),
        getUserTier: vi.fn(),
        getMessageBus: vi.fn(),
        getPolicyEngine: vi.fn(),
        getEnableExtensionReloading: vi.fn().mockReturnValue(false),
        getEnableHooks: vi.fn().mockReturnValue(false),
        getMcpClientManager: vi.fn().mockReturnValue({
            getMcpServers: vi.fn().mockReturnValue({}),
        }),
        getGitService: vi.fn(),
        validatePathAccess: vi.fn().mockReturnValue(undefined),
        getShellExecutionConfig: vi.fn().mockReturnValue({
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            sandboxManager: new NoopSandboxManager(),
            sanitizationConfig: {
                allowedEnvironmentVariables: [],
                blockedEnvironmentVariables: [],
                enableEnvironmentVariableRedaction: false,
            },
        }),
        ...overrides,
    };
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    mockConfig.promptId =
        'test-prompt-id';
    mockConfig.getMessageBus = vi.fn().mockReturnValue(createMockMessageBus());
    mockConfig.getHookSystem = vi
        .fn()
        .mockReturnValue(new HookSystem(mockConfig));
    mockConfig.getGeminiClient = vi
        .fn()
        .mockReturnValue(new GeminiClient(mockConfig));
    mockConfig.getPolicyEngine = vi.fn().mockReturnValue({
        check: async () => {
            const mode = mockConfig.getApprovalMode();
            if (mode === ApprovalMode.YOLO) {
                return { decision: PolicyDecision.ALLOW };
            }
            return { decision: PolicyDecision.ASK_USER };
        },
    });
    return mockConfig;
}
export function createStreamMessageRequest(text, messageId, taskId) {
    const request = {
        jsonrpc: '2.0',
        id: '1',
        method: 'message/stream',
        params: {
            message: {
                kind: 'message',
                role: 'user',
                parts: [{ kind: 'text', text }],
                messageId,
            },
            metadata: {
                coderAgent: {
                    kind: 'agent-settings',
                    workspacePath: '/tmp',
                },
            },
        },
    };
    if (taskId) {
        request.params.taskId = taskId;
    }
    return request;
}
export function assertUniqueFinalEventIsLast(events) {
    // Final event is input-required & final
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const finalEvent = events[events.length - 1].result;
    expect(finalEvent.metadata?.['coderAgent']).toMatchObject({
        kind: 'state-change',
    });
    expect(finalEvent.status?.state).toBe('input-required');
    expect(finalEvent.final).toBe(true);
    // There is only one event with final and its the last
    expect(
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    events.filter((e) => e.result.final).length).toBe(1);
    expect(
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    events.findIndex((e) => e.result.final)).toBe(events.length - 1);
}
export function assertTaskCreationAndWorkingStatus(events) {
    // Initial task creation event
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const taskEvent = events[0].result;
    expect(taskEvent.kind).toBe('task');
    expect(taskEvent.status.state).toBe('submitted');
    // Status update: working
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const workingEvent = events[1].result;
    expect(workingEvent.kind).toBe('status-update');
    expect(workingEvent.status.state).toBe('working');
}
//# sourceMappingURL=testing_utils.js.map