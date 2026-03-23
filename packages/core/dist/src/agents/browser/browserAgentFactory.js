/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { AuthType } from '../../core/contentGenerator.js';
import { BrowserManager } from './browserManager.js';
import { BROWSER_AGENT_NAME } from './browserAgentDefinition.js';
import { MCP_TOOL_PREFIX } from '../../tools/mcp-tool.js';
import { BrowserAgentDefinition, } from './browserAgentDefinition.js';
import { createMcpDeclarativeTools } from './mcpToolWrapper.js';
import { createAnalyzeScreenshotTool } from './analyzeScreenshot.js';
import { injectAutomationOverlay } from './automationOverlay.js';
import { injectInputBlocker } from './inputBlocker.js';
import { debugLogger } from '../../utils/debugLogger.js';
import { PolicyDecision, PRIORITY_SUBAGENT_TOOL, } from '../../policy/types.js';
/**
 * Creates a browser agent definition with MCP tools configured.
 *
 * This is called when the browser agent is invoked via delegate_to_agent.
 * The MCP client is created fresh and tools are wrapped for the agent's
 * isolated registry - NOT registered with the main agent.
 *
 * @param config Runtime configuration
 * @param messageBus Message bus for tool invocations
 * @param printOutput Optional callback for progress messages
 * @returns Fully configured LocalAgentDefinition with MCP tools
 */
export async function createBrowserAgentDefinition(config, messageBus, printOutput) {
    debugLogger.log('Creating browser agent definition with isolated MCP tools...');
    // Create and initialize browser manager with isolated MCP client
    const browserManager = new BrowserManager(config);
    await browserManager.ensureConnection();
    if (printOutput) {
        printOutput('Browser connected with isolated MCP client.');
    }
    // Determine if input blocker should be active (non-headless + enabled)
    const shouldDisableInput = config.shouldDisableBrowserUserInput();
    // Inject automation overlay and input blocker if not in headless mode
    const browserConfig = config.getBrowserAgentConfig();
    if (!browserConfig?.customConfig?.headless) {
        if (printOutput) {
            printOutput('Injecting automation overlay...');
        }
        await injectAutomationOverlay(browserManager);
        if (shouldDisableInput) {
            if (printOutput) {
                printOutput('Injecting input blocker...');
            }
            await injectInputBlocker(browserManager);
        }
    }
    // Create declarative tools from dynamically discovered MCP tools
    // These tools dispatch to browserManager's isolated client
    const mcpTools = await createMcpDeclarativeTools(browserManager, messageBus, shouldDisableInput, browserConfig.customConfig.blockFileUploads);
    const availableToolNames = mcpTools.map((t) => t.name);
    // Register high-priority policy rules for sensitive actions which is not
    // able to be overwrite by YOLO mode.
    const policyEngine = config.getPolicyEngine();
    if (policyEngine) {
        const existingRules = policyEngine.getRules();
        const restrictedTools = ['fill', 'fill_form'];
        // ASK_USER for upload_file and evaluate_script when sensitive action
        // need confirmation.
        if (browserConfig.customConfig.confirmSensitiveActions) {
            restrictedTools.push('upload_file', 'evaluate_script');
        }
        for (const toolName of restrictedTools) {
            const rule = generateAskUserRules(toolName);
            if (!existingRules.some((r) => isRuleEqual(r, rule))) {
                policyEngine.addRule(rule);
            }
        }
        // Reduce noise for read-only tools in default mode
        const readOnlyTools = [
            'take_snapshot',
            'take_screenshot',
            'list_pages',
            'list_network_requests',
        ];
        for (const toolName of readOnlyTools) {
            if (availableToolNames.includes(toolName)) {
                const rule = generateAllowRules(toolName);
                if (!existingRules.some((r) => isRuleEqual(r, rule))) {
                    policyEngine.addRule(rule);
                }
            }
        }
    }
    function generateAskUserRules(toolName) {
        return {
            toolName: `${MCP_TOOL_PREFIX}${BROWSER_AGENT_NAME}_${toolName}`,
            decision: PolicyDecision.ASK_USER,
            priority: 999,
            source: 'BrowserAgent (Sensitive Actions)',
            mcpName: BROWSER_AGENT_NAME,
        };
    }
    function generateAllowRules(toolName) {
        return {
            toolName: `${MCP_TOOL_PREFIX}${BROWSER_AGENT_NAME}_${toolName}`,
            decision: PolicyDecision.ALLOW,
            priority: PRIORITY_SUBAGENT_TOOL,
            source: 'BrowserAgent (Read-Only)',
            mcpName: BROWSER_AGENT_NAME,
        };
    }
    // Check if policy rule the same in all the attributes that we care about
    function isRuleEqual(rule1, rule2) {
        return (rule1.toolName === rule2.toolName &&
            rule1.decision === rule2.decision &&
            rule1.priority === rule2.priority &&
            rule1.mcpName === rule2.mcpName);
    }
    // Validate required semantic tools are available
    const requiredSemanticTools = [
        'click',
        'fill',
        'navigate_page',
        'take_snapshot',
    ];
    const missingSemanticTools = requiredSemanticTools.filter((t) => !availableToolNames.includes(t));
    if (missingSemanticTools.length > 0) {
        debugLogger.warn(`Semantic tools missing (${missingSemanticTools.join(', ')}). ` +
            'Some browser interactions may not work correctly.');
    }
    // Only click_at is strictly required — text input can use press_key or fill.
    const requiredVisualTools = ['click_at'];
    const missingVisualTools = requiredVisualTools.filter((t) => !availableToolNames.includes(t));
    // Check whether vision can be enabled; returns undefined if all gates pass.
    function getVisionDisabledReason() {
        const browserConfig = config.getBrowserAgentConfig();
        if (!browserConfig.customConfig.visualModel) {
            return 'No visualModel configured.';
        }
        if (missingVisualTools.length > 0) {
            return (`Visual tools missing (${missingVisualTools.join(', ')}). ` +
                `The installed chrome-devtools-mcp version may be too old.`);
        }
        const authType = config.getContentGeneratorConfig()?.authType;
        const blockedAuthTypes = new Set([
            AuthType.LOGIN_WITH_GOOGLE,
            AuthType.LEGACY_CLOUD_SHELL,
            AuthType.COMPUTE_ADC,
        ]);
        if (authType && blockedAuthTypes.has(authType)) {
            return 'Visual agent model not available for current auth type.';
        }
        return undefined;
    }
    const allTools = [...mcpTools];
    const visionDisabledReason = getVisionDisabledReason();
    if (visionDisabledReason) {
        debugLogger.log(`Vision disabled: ${visionDisabledReason}`);
    }
    else {
        allTools.push(createAnalyzeScreenshotTool(browserManager, config, messageBus));
    }
    debugLogger.log(`Created ${allTools.length} tools for browser agent: ` +
        allTools.map((t) => t.name).join(', '));
    // Create configured definition with tools
    // BrowserAgentDefinition is a factory function - call it with config
    const baseDefinition = BrowserAgentDefinition(config, !visionDisabledReason);
    const definition = {
        ...baseDefinition,
        toolConfig: {
            tools: allTools,
        },
    };
    return { definition, browserManager };
}
/**
 * Cleans up browser resources after agent execution.
 *
 * @param browserManager The browser manager to clean up
 */
export async function cleanupBrowserAgent(browserManager) {
    try {
        await browserManager.close();
        debugLogger.log('Browser agent cleanup complete');
    }
    catch (error) {
        debugLogger.error(`Error during browser cleanup: ${error instanceof Error ? error.message : String(error)}`);
    }
}
//# sourceMappingURL=browserAgentFactory.js.map