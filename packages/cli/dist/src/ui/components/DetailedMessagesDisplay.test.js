import { jsx as _jsx } from "react/jsx-runtime";
/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { renderWithProviders } from '../../test-utils/render.js';
import { DetailedMessagesDisplay } from './DetailedMessagesDisplay.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Box } from 'ink';
import { createMockSettings } from '../../test-utils/settings.js';
import { useConsoleMessages } from '../hooks/useConsoleMessages.js';
vi.mock('../hooks/useConsoleMessages.js', () => ({
    useConsoleMessages: vi.fn(),
}));
vi.mock('./shared/ScrollableList.js', () => ({
    ScrollableList: ({ data, renderItem, }) => (_jsx(Box, { flexDirection: "column", children: data.map((item, index) => (_jsx(Box, { children: renderItem({ item }) }, index))) })),
}));
describe('DetailedMessagesDisplay', () => {
    beforeEach(() => {
        vi.mocked(useConsoleMessages).mockReturnValue({
            consoleMessages: [],
            clearConsoleMessages: vi.fn(),
        });
    });
    it('renders nothing when messages are empty', async () => {
        const { lastFrame, unmount } = await renderWithProviders(_jsx(DetailedMessagesDisplay, { maxHeight: 10, width: 80, hasFocus: false }), {
            settings: createMockSettings({ ui: { errorVerbosity: 'full' } }),
        });
        expect(lastFrame({ allowEmpty: true })).toBe('');
        unmount();
    });
    it('renders messages correctly', async () => {
        const messages = [
            { type: 'log', content: 'Log message', count: 1 },
            { type: 'warn', content: 'Warning message', count: 1 },
            { type: 'error', content: 'Error message', count: 1 },
            { type: 'debug', content: 'Debug message', count: 1 },
        ];
        vi.mocked(useConsoleMessages).mockReturnValue({
            consoleMessages: messages,
            clearConsoleMessages: vi.fn(),
        });
        const { lastFrame, unmount } = await renderWithProviders(_jsx(DetailedMessagesDisplay, { maxHeight: 20, width: 80, hasFocus: true }), {
            settings: createMockSettings({ ui: { errorVerbosity: 'full' } }),
        });
        const output = lastFrame();
        expect(output).toMatchSnapshot();
        unmount();
    });
    it('shows the F12 hint even in low error verbosity mode', async () => {
        const messages = [
            { type: 'error', content: 'Error message', count: 1 },
        ];
        vi.mocked(useConsoleMessages).mockReturnValue({
            consoleMessages: messages,
            clearConsoleMessages: vi.fn(),
        });
        const { lastFrame, unmount } = await renderWithProviders(_jsx(DetailedMessagesDisplay, { maxHeight: 20, width: 80, hasFocus: true }), {
            settings: createMockSettings({ ui: { errorVerbosity: 'low' } }),
        });
        expect(lastFrame()).toContain('(F12 to close)');
        unmount();
    });
    it('shows the F12 hint in full error verbosity mode', async () => {
        const messages = [
            { type: 'error', content: 'Error message', count: 1 },
        ];
        vi.mocked(useConsoleMessages).mockReturnValue({
            consoleMessages: messages,
            clearConsoleMessages: vi.fn(),
        });
        const { lastFrame, unmount } = await renderWithProviders(_jsx(DetailedMessagesDisplay, { maxHeight: 20, width: 80, hasFocus: true }), {
            settings: createMockSettings({ ui: { errorVerbosity: 'full' } }),
        });
        expect(lastFrame()).toContain('(F12 to close)');
        unmount();
    });
    it('renders message counts', async () => {
        const messages = [
            { type: 'log', content: 'Repeated message', count: 5 },
        ];
        vi.mocked(useConsoleMessages).mockReturnValue({
            consoleMessages: messages,
            clearConsoleMessages: vi.fn(),
        });
        const { lastFrame, unmount } = await renderWithProviders(_jsx(DetailedMessagesDisplay, { maxHeight: 10, width: 80, hasFocus: false }), {
            settings: createMockSettings({ ui: { errorVerbosity: 'full' } }),
        });
        const output = lastFrame();
        expect(output).toMatchSnapshot();
        unmount();
    });
});
//# sourceMappingURL=DetailedMessagesDisplay.test.js.map