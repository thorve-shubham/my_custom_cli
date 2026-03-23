import { jsx as _jsx } from "react/jsx-runtime";
/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { render } from '../../../test-utils/render.js';
import { describe, it, expect } from 'vitest';
import { SearchModeDisplay, NavigationHelpDisplay, NoResultsDisplay, } from './SessionBrowserNav.js';
import { SessionListHeader } from './SessionListHeader.js';
describe('SessionBrowser Search and Navigation Components', () => {
    it('SearchModeDisplay renders correctly with query', async () => {
        const mockState = { searchQuery: 'test query' };
        const { lastFrame } = await render(_jsx(SearchModeDisplay, { state: mockState }));
        expect(lastFrame()).toMatchSnapshot();
    });
    it('NavigationHelp renders correctly', async () => {
        const { lastFrame } = await render(_jsx(NavigationHelpDisplay, {}));
        expect(lastFrame()).toMatchSnapshot();
    });
    it('SessionListHeader renders correctly', async () => {
        const mockState = {
            totalSessions: 10,
            searchQuery: '',
            sortOrder: 'date',
            sortReverse: false,
        };
        const { lastFrame } = await render(_jsx(SessionListHeader, { state: mockState }));
        expect(lastFrame()).toMatchSnapshot();
    });
    it('SessionListHeader renders correctly with filter', async () => {
        const mockState = {
            totalSessions: 5,
            searchQuery: 'test',
            sortOrder: 'name',
            sortReverse: true,
        };
        const { lastFrame } = await render(_jsx(SessionListHeader, { state: mockState }));
        expect(lastFrame()).toMatchSnapshot();
    });
    it('NoResultsDisplay renders correctly', async () => {
        const mockState = { searchQuery: 'no match' };
        const { lastFrame } = await render(_jsx(NoResultsDisplay, { state: mockState }));
        expect(lastFrame()).toMatchSnapshot();
    });
});
//# sourceMappingURL=SessionBrowserSearchNav.test.js.map