/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { CommandKind, } from './types.js';
import { MessageType } from '../types.js';
async function listTools(context, showDescriptions) {
    const toolRegistry = context.services.agentContext?.toolRegistry;
    if (!toolRegistry) {
        context.ui.addItem({
            type: MessageType.ERROR,
            text: 'Could not retrieve tool registry.',
        });
        return;
    }
    const tools = toolRegistry.getAllTools();
    // Filter out MCP tools by checking for the absence of a serverName property
    const geminiTools = tools.filter((tool) => !('serverName' in tool));
    const toolsListItem = {
        type: MessageType.TOOLS_LIST,
        tools: geminiTools.map((tool) => ({
            name: tool.name,
            displayName: tool.displayName,
            description: tool.description,
        })),
        showDescriptions,
    };
    context.ui.addItem(toolsListItem);
}
const listSubCommand = {
    name: 'list',
    description: 'List available Gemini CLI tools.',
    kind: CommandKind.BUILT_IN,
    autoExecute: true,
    action: async (context) => listTools(context, false),
};
const descSubCommand = {
    name: 'desc',
    altNames: ['descriptions'],
    description: 'List available Gemini CLI tools with descriptions.',
    kind: CommandKind.BUILT_IN,
    autoExecute: true,
    action: async (context) => listTools(context, true),
};
export const toolsCommand = {
    name: 'tools',
    description: 'List available Gemini CLI tools. Use /tools desc to include descriptions.',
    kind: CommandKind.BUILT_IN,
    autoExecute: false,
    subCommands: [listSubCommand, descSubCommand],
    action: async (context, args) => {
        const subCommand = args?.trim();
        // Keep backward compatibility for typed arguments while exposing subcommands in TUI.
        const useShowDescriptions = subCommand === 'desc' || subCommand === 'descriptions';
        await listTools(context, useShowDescriptions);
    },
};
//# sourceMappingURL=toolsCommand.js.map