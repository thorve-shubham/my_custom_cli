import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { Box, Text } from 'ink';
import { theme } from '../semantic-colors.js';
import { Colors } from '../colors.js';
import { useTerminalSize } from '../hooks/useTerminalSize.js';
import { useKeypress } from '../hooks/useKeypress.js';
import path from 'node:path';
import { formatRelativeTime, getSessionFiles, } from '../../utils/sessionUtils.js';
const SESSIONS_PER_PAGE = 20;
// Approximate total width reserved for non-message columns and separators
// (prefix, index, message count, age, pipes, and padding) in a session row.
// If the SessionItem layout changes, update this accordingly.
const FIXED_SESSION_COLUMNS_WIDTH = 30;
import { SearchModeDisplay, NavigationHelpDisplay, NoResultsDisplay, } from './SessionBrowser/SessionBrowserNav.js';
import { SessionListHeader } from './SessionBrowser/SessionListHeader.js';
import { SessionBrowserLoading } from './SessionBrowser/SessionBrowserLoading.js';
import { SessionBrowserError } from './SessionBrowser/SessionBrowserError.js';
import { SessionBrowserEmpty } from './SessionBrowser/SessionBrowserEmpty.js';
import { sortSessions, filterSessions } from './SessionBrowser/utils.js';
/**
 * Table header component with column labels and scroll indicators.
 */
const SessionTableHeader = ({ state, }) => (_jsxs(Box, { flexDirection: "row", marginTop: 1, children: [_jsx(Text, { children: state.scrollOffset > 0 ? _jsx(Text, { children: "\u25B2 " }) : '  ' }), _jsx(Box, { width: 5, flexShrink: 0, children: _jsx(Text, { color: Colors.Gray, bold: true, children: "Index" }) }), _jsx(Text, { color: Colors.Gray, children: " \u2502 " }), _jsx(Box, { width: 4, flexShrink: 0, children: _jsx(Text, { color: Colors.Gray, bold: true, children: "Msgs" }) }), _jsx(Text, { color: Colors.Gray, children: " \u2502 " }), _jsx(Box, { width: 4, flexShrink: 0, children: _jsx(Text, { color: Colors.Gray, bold: true, children: "Age" }) }), _jsx(Text, { color: Colors.Gray, children: " \u2502 " }), _jsx(Box, { flexShrink: 0, children: _jsx(Text, { color: Colors.Gray, bold: true, children: state.searchQuery ? 'Match' : 'Name' }) })] }));
/**
 * Match snippet display component for search results.
 */
const MatchSnippetDisplay = ({ session, textColor, }) => {
    if (!session.matchSnippets || session.matchSnippets.length === 0) {
        return null;
    }
    const firstMatch = session.matchSnippets[0];
    const rolePrefix = firstMatch.role === 'user' ? 'You:   ' : 'Gemini:';
    const roleColor = textColor(firstMatch.role === 'user' ? Colors.AccentGreen : Colors.AccentBlue);
    return (_jsxs(_Fragment, { children: [_jsxs(Text, { color: roleColor, bold: true, children: [rolePrefix, ' '] }), firstMatch.before, _jsx(Text, { color: textColor(Colors.AccentRed), bold: true, children: firstMatch.match }), firstMatch.after] }));
};
/**
 * Individual session row component.
 */
const SessionItem = ({ session, state, terminalWidth, formatRelativeTime, }) => {
    const originalIndex = state.startIndex + state.visibleSessions.indexOf(session);
    const isActive = originalIndex === state.activeIndex;
    const isDisabled = session.isCurrentSession;
    const textColor = (c = Colors.Foreground) => {
        if (isDisabled) {
            return Colors.Gray;
        }
        return isActive ? theme.ui.focus : c;
    };
    const prefix = isActive ? '❯ ' : '  ';
    let additionalInfo = '';
    let matchDisplay = null;
    // Add "(current)" label for the current session
    if (session.isCurrentSession) {
        additionalInfo = ' (current)';
    }
    // Show match snippets if searching and matches exist
    if (state.searchQuery &&
        session.matchSnippets &&
        session.matchSnippets.length > 0) {
        matchDisplay = (_jsx(MatchSnippetDisplay, { session: session, textColor: textColor }));
        if (session.matchCount && session.matchCount > 1) {
            additionalInfo += ` (+${session.matchCount - 1} more)`;
        }
    }
    // Reserve a few characters for metadata like " (current)" so the name doesn't wrap awkwardly.
    const reservedForMeta = additionalInfo ? additionalInfo.length + 1 : 0;
    const availableMessageWidth = Math.max(20, terminalWidth - FIXED_SESSION_COLUMNS_WIDTH - reservedForMeta);
    const truncatedMessage = matchDisplay ||
        (session.displayName.length === 0 ? (_jsx(Text, { color: textColor(Colors.Gray), dimColor: true, children: "(No messages)" })) : session.displayName.length > availableMessageWidth ? (session.displayName.slice(0, availableMessageWidth - 1) + '…') : (session.displayName));
    return (_jsxs(Box, { flexDirection: "row", backgroundColor: isActive ? theme.background.focus : undefined, children: [_jsx(Text, { color: textColor(), dimColor: isDisabled, children: prefix }), _jsx(Box, { width: 5, children: _jsxs(Text, { color: textColor(), dimColor: isDisabled, children: ["#", originalIndex + 1] }) }), _jsxs(Text, { color: textColor(Colors.Gray), dimColor: isDisabled, children: [' ', "\u2502", ' '] }), _jsx(Box, { width: 4, children: _jsx(Text, { color: textColor(), dimColor: isDisabled, children: session.messageCount }) }), _jsxs(Text, { color: textColor(Colors.Gray), dimColor: isDisabled, children: [' ', "\u2502", ' '] }), _jsx(Box, { width: 4, children: _jsx(Text, { color: textColor(), dimColor: isDisabled, children: formatRelativeTime(session.lastUpdated, 'short') }) }), _jsxs(Text, { color: textColor(Colors.Gray), dimColor: isDisabled, children: [' ', "\u2502", ' '] }), _jsx(Box, { flexGrow: 1, children: _jsxs(Text, { color: textColor(Colors.Comment), dimColor: isDisabled, children: [truncatedMessage, additionalInfo && (_jsx(Text, { color: textColor(Colors.Gray), dimColor: true, bold: false, children: additionalInfo }))] }) })] }));
};
/**
 * Session list container component.
 */
const SessionList = ({ state, formatRelativeTime, }) => (_jsxs(Box, { flexDirection: "column", children: [_jsxs(Box, { flexDirection: "column", children: [!state.isSearchMode && _jsx(NavigationHelpDisplay, {}), _jsx(SessionTableHeader, { state: state })] }), state.visibleSessions.map((session) => (_jsx(SessionItem, { session: session, state: state, terminalWidth: state.terminalWidth, formatRelativeTime: formatRelativeTime }, session.id))), _jsx(Text, { color: Colors.Gray, children: state.endIndex < state.totalSessions ? _jsx(_Fragment, { children: "\u25BC" }) : _jsx(Text, { dimColor: true, children: "\u25BC" }) })] }));
/**
 * Hook to manage all SessionBrowser state.
 */
export const useSessionBrowserState = (initialSessions = [], initialLoading = true, initialError = null) => {
    const { columns: terminalWidth } = useTerminalSize();
    const [sessions, setSessions] = useState(initialSessions);
    const [loading, setLoading] = useState(initialLoading);
    const [error, setError] = useState(initialError);
    const [activeIndex, setActiveIndex] = useState(0);
    const [scrollOffset, setScrollOffset] = useState(0);
    const [sortOrder, setSortOrder] = useState('date');
    const [sortReverse, setSortReverse] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearchMode, setIsSearchMode] = useState(false);
    const [hasLoadedFullContent, setHasLoadedFullContent] = useState(false);
    const loadingFullContentRef = useRef(false);
    const filteredAndSortedSessions = useMemo(() => {
        const filtered = filterSessions(sessions, searchQuery);
        return sortSessions(filtered, sortOrder, sortReverse);
    }, [sessions, searchQuery, sortOrder, sortReverse]);
    // Reset full content flag when search is cleared
    useEffect(() => {
        if (!searchQuery) {
            setHasLoadedFullContent(false);
            loadingFullContentRef.current = false;
        }
    }, [searchQuery]);
    const totalSessions = filteredAndSortedSessions.length;
    const startIndex = scrollOffset;
    const endIndex = Math.min(scrollOffset + SESSIONS_PER_PAGE, totalSessions);
    const visibleSessions = filteredAndSortedSessions.slice(startIndex, endIndex);
    const state = {
        sessions,
        setSessions,
        loading,
        setLoading,
        error,
        setError,
        activeIndex,
        setActiveIndex,
        scrollOffset,
        setScrollOffset,
        searchQuery,
        setSearchQuery,
        isSearchMode,
        setIsSearchMode,
        hasLoadedFullContent,
        setHasLoadedFullContent,
        sortOrder,
        setSortOrder,
        sortReverse,
        setSortReverse,
        terminalWidth,
        filteredAndSortedSessions,
        totalSessions,
        startIndex,
        endIndex,
        visibleSessions,
    };
    return state;
};
/**
 * Hook to load sessions on mount.
 */
const useLoadSessions = (config, state) => {
    const { setSessions, setLoading, setError, isSearchMode, hasLoadedFullContent, setHasLoadedFullContent, } = state;
    useEffect(() => {
        const loadSessions = async () => {
            try {
                const chatsDir = path.join(config.storage.getProjectTempDir(), 'chats');
                const sessionData = await getSessionFiles(chatsDir, config.getSessionId());
                setSessions(sessionData);
                setLoading(false);
            }
            catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load sessions');
                setLoading(false);
            }
        };
        // eslint-disable-next-line @typescript-eslint/no-floating-promises
        loadSessions();
    }, [config, setSessions, setLoading, setError]);
    useEffect(() => {
        const loadFullContent = async () => {
            if (isSearchMode && !hasLoadedFullContent) {
                try {
                    const chatsDir = path.join(config.storage.getProjectTempDir(), 'chats');
                    const sessionData = await getSessionFiles(chatsDir, config.getSessionId(), { includeFullContent: true });
                    setSessions(sessionData);
                    setHasLoadedFullContent(true);
                }
                catch (err) {
                    setError(err instanceof Error
                        ? err.message
                        : 'Failed to load full session content');
                }
            }
        };
        // eslint-disable-next-line @typescript-eslint/no-floating-promises
        loadFullContent();
    }, [
        isSearchMode,
        hasLoadedFullContent,
        config,
        setSessions,
        setHasLoadedFullContent,
        setError,
    ]);
};
/**
 * Hook to handle selection movement.
 */
export const useMoveSelection = (state) => {
    const { totalSessions, activeIndex, scrollOffset, setActiveIndex, setScrollOffset, } = state;
    return useCallback((delta) => {
        const newIndex = Math.max(0, Math.min(totalSessions - 1, activeIndex + delta));
        setActiveIndex(newIndex);
        // Adjust scroll offset if needed
        if (newIndex < scrollOffset) {
            setScrollOffset(newIndex);
        }
        else if (newIndex >= scrollOffset + SESSIONS_PER_PAGE) {
            setScrollOffset(newIndex - SESSIONS_PER_PAGE + 1);
        }
    }, [totalSessions, activeIndex, scrollOffset, setActiveIndex, setScrollOffset]);
};
/**
 * Hook to handle sort order cycling.
 */
export const useCycleSortOrder = (state) => {
    const { sortOrder, setSortOrder } = state;
    return useCallback(() => {
        const orders = [
            'date',
            'messages',
            'name',
        ];
        const currentIndex = orders.indexOf(sortOrder);
        const nextIndex = (currentIndex + 1) % orders.length;
        setSortOrder(orders[nextIndex]);
    }, [sortOrder, setSortOrder]);
};
/**
 * Hook to handle SessionBrowser input.
 */
export const useSessionBrowserInput = (state, moveSelection, cycleSortOrder, onResumeSession, onDeleteSession, onExit) => {
    useKeypress((key) => {
        if (state.isSearchMode) {
            // Search-specific input handling.  Only control/symbols here.
            if (key.name === 'escape') {
                state.setIsSearchMode(false);
                state.setSearchQuery('');
                state.setActiveIndex(0);
                state.setScrollOffset(0);
                return true;
            }
            else if (key.name === 'backspace') {
                state.setSearchQuery((prev) => prev.slice(0, -1));
                state.setActiveIndex(0);
                state.setScrollOffset(0);
                return true;
            }
            else if (key.sequence &&
                key.sequence.length === 1 &&
                !key.alt &&
                !key.ctrl &&
                !key.cmd) {
                state.setSearchQuery((prev) => prev + key.sequence);
                state.setActiveIndex(0);
                state.setScrollOffset(0);
                return true;
            }
        }
        else {
            // Navigation mode input handling.  We're keeping the letter-based controls for non-search
            // mode only, because the letters need to act as input for the search.
            if (key.sequence === 'g') {
                state.setActiveIndex(0);
                state.setScrollOffset(0);
                return true;
            }
            else if (key.sequence === 'G') {
                state.setActiveIndex(state.totalSessions - 1);
                state.setScrollOffset(Math.max(0, state.totalSessions - SESSIONS_PER_PAGE));
                return true;
            }
            // Sorting controls.
            else if (key.sequence === 's') {
                cycleSortOrder();
                return true;
            }
            else if (key.sequence === 'r') {
                state.setSortReverse(!state.sortReverse);
                return true;
            }
            // Searching and exit controls.
            else if (key.sequence === '/') {
                state.setIsSearchMode(true);
                return true;
            }
            else if (key.sequence === 'q' ||
                key.sequence === 'Q' ||
                key.name === 'escape') {
                onExit();
                return true;
            }
            // Delete session control.
            else if (key.sequence === 'x' || key.sequence === 'X') {
                const selectedSession = state.filteredAndSortedSessions[state.activeIndex];
                if (selectedSession && !selectedSession.isCurrentSession) {
                    onDeleteSession(selectedSession)
                        .then(() => {
                        // Remove the session from the state
                        state.setSessions(state.sessions.filter((s) => s.id !== selectedSession.id));
                        // Adjust active index if needed
                        if (state.activeIndex >=
                            state.filteredAndSortedSessions.length - 1) {
                            state.setActiveIndex(Math.max(0, state.filteredAndSortedSessions.length - 2));
                        }
                    })
                        .catch((error) => {
                        state.setError(`Failed to delete session: ${error instanceof Error ? error.message : 'Unknown error'}`);
                    });
                }
                return true;
            }
            // less-like u/d controls.
            else if (key.sequence === 'u') {
                moveSelection(-Math.round(SESSIONS_PER_PAGE / 2));
                return true;
            }
            else if (key.sequence === 'd') {
                moveSelection(Math.round(SESSIONS_PER_PAGE / 2));
                return true;
            }
        }
        // Handling regardless of search mode.
        if (key.name === 'enter' &&
            state.filteredAndSortedSessions[state.activeIndex]) {
            const selectedSession = state.filteredAndSortedSessions[state.activeIndex];
            // Don't allow resuming the current session
            if (!selectedSession.isCurrentSession) {
                onResumeSession(selectedSession);
            }
            return true;
        }
        else if (key.name === 'up') {
            moveSelection(-1);
            return true;
        }
        else if (key.name === 'down') {
            moveSelection(1);
            return true;
        }
        else if (key.name === 'pageup') {
            moveSelection(-SESSIONS_PER_PAGE);
            return true;
        }
        else if (key.name === 'pagedown') {
            moveSelection(SESSIONS_PER_PAGE);
            return true;
        }
        return false;
    }, { isActive: true });
};
export function SessionBrowserView({ state, }) {
    if (state.loading) {
        return _jsx(SessionBrowserLoading, {});
    }
    if (state.error) {
        return _jsx(SessionBrowserError, { state: state });
    }
    if (state.sessions.length === 0) {
        return _jsx(SessionBrowserEmpty, {});
    }
    return (_jsxs(Box, { flexDirection: "column", paddingX: 1, children: [_jsx(SessionListHeader, { state: state }), state.isSearchMode && _jsx(SearchModeDisplay, { state: state }), state.totalSessions === 0 ? (_jsx(NoResultsDisplay, { state: state })) : (_jsx(SessionList, { state: state, formatRelativeTime: formatRelativeTime }))] }));
}
export function SessionBrowser({ config, onResumeSession, onDeleteSession, onExit, }) {
    // Use all our custom hooks
    const state = useSessionBrowserState();
    useLoadSessions(config, state);
    const moveSelection = useMoveSelection(state);
    const cycleSortOrder = useCycleSortOrder(state);
    useSessionBrowserInput(state, moveSelection, cycleSortOrder, onResumeSession, onDeleteSession, onExit);
    return _jsx(SessionBrowserView, { state: state });
}
//# sourceMappingURL=SessionBrowser.js.map