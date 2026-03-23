import { jsx as _jsx } from "react/jsx-runtime";
import { StatsDisplay } from './StatsDisplay.js';
import { useSessionStats } from '../contexts/SessionContext.js';
import { useConfig } from '../contexts/ConfigContext.js';
import { escapeShellArg, getShellConfiguration } from '@google/gemini-cli-core';
export const SessionSummaryDisplay = ({ duration, }) => {
    const { stats } = useSessionStats();
    const config = useConfig();
    const { shell } = getShellConfiguration();
    const worktreeSettings = config.getWorktreeSettings();
    const escapedSessionId = escapeShellArg(stats.sessionId, shell);
    let footer = `To resume this session: gemini --resume ${escapedSessionId}`;
    if (worktreeSettings) {
        footer =
            `To resume work in this worktree: cd ${escapeShellArg(worktreeSettings.path, shell)} && gemini --resume ${escapedSessionId}\n` +
                `To remove manually: git worktree remove ${escapeShellArg(worktreeSettings.path, shell)}`;
    }
    return (_jsx(StatsDisplay, { title: "Agent powering down. Goodbye!", duration: duration, footer: footer }));
};
//# sourceMappingURL=SessionSummaryDisplay.js.map