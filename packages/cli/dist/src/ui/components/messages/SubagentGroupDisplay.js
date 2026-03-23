import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId } from 'react';
import { Box, Text } from 'ink';
import { theme } from '../../semantic-colors.js';
import { isSubagentProgress, checkExhaustive, } from '@google/gemini-cli-core';
import { SubagentProgressDisplay, formatToolArgs, } from './SubagentProgressDisplay.js';
import { useOverflowActions } from '../../contexts/OverflowContext.js';
export const SubagentGroupDisplay = ({ toolCalls, availableTerminalHeight, terminalWidth, borderColor, borderDimColor, isFirst, isExpandable = true, }) => {
    const isExpanded = availableTerminalHeight === undefined;
    const overflowActions = useOverflowActions();
    const uniqueId = useId();
    const overflowId = `subagent-${uniqueId}`;
    useEffect(() => {
        if (isExpandable && overflowActions) {
            // Register with the global overflow system so "ctrl+o to expand" shows in the sticky footer
            // and AppContainer passes the shortcut through.
            overflowActions.addOverflowingId(overflowId);
        }
        return () => {
            if (overflowActions) {
                overflowActions.removeOverflowingId(overflowId);
            }
        };
    }, [isExpandable, overflowActions, overflowId]);
    if (toolCalls.length === 0) {
        return null;
    }
    let headerText = '';
    if (toolCalls.length === 1) {
        const singleAgent = toolCalls[0].resultDisplay;
        if (isSubagentProgress(singleAgent)) {
            switch (singleAgent.state) {
                case 'completed':
                    headerText = 'Agent Completed';
                    break;
                case 'cancelled':
                    headerText = 'Agent Cancelled';
                    break;
                case 'error':
                    headerText = 'Agent Error';
                    break;
                default:
                    headerText = 'Running Agent...';
                    break;
            }
        }
        else {
            headerText = 'Running Agent...';
        }
    }
    else {
        let completedCount = 0;
        let runningCount = 0;
        for (const tc of toolCalls) {
            const progress = tc.resultDisplay;
            if (isSubagentProgress(progress)) {
                if (progress.state === 'completed')
                    completedCount++;
                else if (progress.state === 'running')
                    runningCount++;
            }
            else {
                // It hasn't emitted progress yet, but it is "running"
                runningCount++;
            }
        }
        if (completedCount === toolCalls.length) {
            headerText = `${toolCalls.length} Agents Completed`;
        }
        else if (completedCount > 0) {
            headerText = `${toolCalls.length} Agents (${runningCount} running, ${completedCount} completed)...`;
        }
        else {
            headerText = `Running ${toolCalls.length} Agents...`;
        }
    }
    const toggleText = `(ctrl+o to ${isExpanded ? 'collapse' : 'expand'})`;
    const renderCollapsedRow = (key, agentName, icon, content, displayArgs) => (_jsxs(Box, { flexDirection: "row", marginLeft: 0, marginTop: 0, children: [_jsx(Box, { minWidth: 2, flexShrink: 0, children: icon }), _jsx(Box, { flexShrink: 0, children: _jsx(Text, { bold: true, color: theme.text.primary, wrap: "truncate", children: agentName }) }), _jsx(Box, { flexShrink: 0, children: _jsx(Text, { color: theme.text.secondary, children: " \u00B7 " }) }), _jsx(Box, { flexShrink: 1, minWidth: 0, children: _jsxs(Text, { color: theme.text.secondary, wrap: "truncate", children: [content, displayArgs && ` ${displayArgs}`] }) })] }, key));
    return (_jsxs(Box, { flexDirection: "column", width: terminalWidth, borderLeft: true, borderRight: true, borderTop: isFirst, borderBottom: false, borderColor: borderColor, borderDimColor: borderDimColor, borderStyle: "round", paddingLeft: 1, paddingTop: 0, paddingBottom: 0, children: [_jsxs(Box, { flexDirection: "row", gap: 1, marginBottom: isExpanded ? 1 : 0, children: [_jsx(Text, { color: theme.text.secondary, children: "\u2261" }), _jsx(Text, { bold: true, color: theme.text.primary, children: headerText }), isExpandable && _jsx(Text, { color: theme.text.secondary, children: toggleText })] }), toolCalls.map((toolCall) => {
                const progress = toolCall.resultDisplay;
                if (!isSubagentProgress(progress)) {
                    const agentName = toolCall.name || 'agent';
                    if (!isExpanded) {
                        return renderCollapsedRow(toolCall.callId, agentName, _jsx(Text, { color: theme.text.primary, children: "!" }), 'Starting...');
                    }
                    else {
                        return (_jsxs(Box, { flexDirection: "column", marginLeft: 0, marginBottom: 1, children: [_jsxs(Box, { flexDirection: "row", gap: 1, children: [_jsx(Text, { color: theme.text.primary, children: "!" }), _jsx(Text, { bold: true, color: theme.text.primary, children: agentName })] }), _jsx(Box, { marginLeft: 2, children: _jsx(Text, { color: theme.text.secondary, children: "Starting..." }) })] }, toolCall.callId));
                    }
                }
                const lastActivity = progress.recentActivity[progress.recentActivity.length - 1];
                // Collapsed View: Show single compact line per agent
                if (!isExpanded) {
                    let content = 'Starting...';
                    let formattedArgs;
                    if (progress.state === 'completed') {
                        if (progress.terminateReason &&
                            progress.terminateReason !== 'GOAL') {
                            content = `Finished Early (${progress.terminateReason})`;
                        }
                        else {
                            content = 'Completed successfully';
                        }
                    }
                    else if (lastActivity) {
                        // Match expanded view logic exactly:
                        // Primary text: displayName || content
                        content = lastActivity.displayName || lastActivity.content;
                        // Secondary text: description || formatToolArgs(args)
                        if (lastActivity.description) {
                            formattedArgs = lastActivity.description;
                        }
                        else if (lastActivity.type === 'tool_call' && lastActivity.args) {
                            formattedArgs = formatToolArgs(lastActivity.args);
                        }
                    }
                    const displayArgs = progress.state === 'completed' ? '' : formattedArgs;
                    const renderStatusIcon = () => {
                        const state = progress.state ?? 'running';
                        switch (state) {
                            case 'running':
                                return _jsx(Text, { color: theme.text.primary, children: "!" });
                            case 'completed':
                                return _jsx(Text, { color: theme.status.success, children: "\u2713" });
                            case 'cancelled':
                                return _jsx(Text, { color: theme.status.warning, children: "\u2139" });
                            case 'error':
                                return _jsx(Text, { color: theme.status.error, children: "\u2717" });
                            default:
                                return checkExhaustive(state);
                        }
                    };
                    return renderCollapsedRow(toolCall.callId, progress.agentName, renderStatusIcon(), lastActivity?.type === 'thought' ? `💭 ${content}` : content, displayArgs);
                }
                // Expanded View: Render full history
                return (_jsx(Box, { flexDirection: "column", marginLeft: 0, marginBottom: 1, children: _jsx(SubagentProgressDisplay, { progress: progress, terminalWidth: terminalWidth }) }, toolCall.callId));
            })] }));
};
//# sourceMappingURL=SubagentGroupDisplay.js.map