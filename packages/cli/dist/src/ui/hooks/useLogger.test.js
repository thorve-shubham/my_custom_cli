import { jsx as _jsx } from "react/jsx-runtime";
/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { act } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '../../test-utils/render.js';
import { useLogger } from './useLogger.js';
import { sessionId as globalSessionId, Logger, } from '@google/gemini-cli-core';
import { ConfigContext } from '../contexts/ConfigContext.js';
let deferredInit;
// Mock Logger
vi.mock('@google/gemini-cli-core', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        Logger: vi.fn().mockImplementation((id) => ({
            initialize: vi.fn().mockImplementation(() => new Promise((resolve) => {
                deferredInit = { resolve };
            })),
            sessionId: id,
        })),
    };
});
describe('useLogger', () => {
    const mockStorage = {};
    const mockConfig = {
        getSessionId: vi.fn().mockReturnValue('active-session-id'),
    };
    beforeEach(() => {
        vi.clearAllMocks();
    });
    it('should initialize with the global sessionId by default', async () => {
        const { result } = await renderHook(() => useLogger(mockStorage));
        expect(result.current).toBeNull();
        await act(async () => {
            deferredInit.resolve();
        });
        expect(result.current).not.toBeNull();
        expect(Logger).toHaveBeenCalledWith(globalSessionId, mockStorage);
    });
    it('should initialize with the active sessionId from ConfigContext when available', async () => {
        const wrapper = ({ children }) => (_jsx(ConfigContext.Provider, { value: mockConfig, children: children }));
        const { result } = await renderHook(() => useLogger(mockStorage), {
            wrapper,
        });
        expect(result.current).toBeNull();
        await act(async () => {
            deferredInit.resolve();
        });
        expect(result.current).not.toBeNull();
        expect(Logger).toHaveBeenCalledWith('active-session-id', mockStorage);
    });
});
//# sourceMappingURL=useLogger.test.js.map