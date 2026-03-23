/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { BaseDeclarativeTool, BaseToolInvocation, Kind, ToolConfirmationOutcome, } from './tools.js';
import path from 'node:path';
import { EXIT_PLAN_MODE_TOOL_NAME } from './tool-names.js';
import { validatePlanPath, validatePlanContent } from '../utils/planUtils.js';
import { ApprovalMode } from '../policy/types.js';
import { resolveToRealPath, isSubpath } from '../utils/paths.js';
import { logPlanExecution } from '../telemetry/loggers.js';
import { PlanExecutionEvent } from '../telemetry/types.js';
import { getExitPlanModeDefinition } from './definitions/coreTools.js';
import { resolveToolDeclaration } from './definitions/resolver.js';
import { getPlanModeExitMessage } from '../utils/approvalModeUtils.js';
export class ExitPlanModeTool extends BaseDeclarativeTool {
    config;
    static Name = EXIT_PLAN_MODE_TOOL_NAME;
    constructor(config, messageBus) {
        const plansDir = config.storage.getPlansDir();
        const definition = getExitPlanModeDefinition(plansDir);
        super(ExitPlanModeTool.Name, 'Exit Plan Mode', definition.base.description, Kind.Plan, definition.base.parametersJsonSchema, messageBus);
        this.config = config;
    }
    validateToolParamValues(params) {
        if (!params.plan_path || params.plan_path.trim() === '') {
            return 'plan_path is required.';
        }
        // Since validateToolParamValues is synchronous, we use a basic synchronous check
        // for path traversal safety. High-level async validation is deferred to shouldConfirmExecute.
        const plansDir = resolveToRealPath(this.config.storage.getPlansDir());
        const resolvedPath = path.resolve(this.config.getTargetDir(), params.plan_path);
        const realPath = resolveToRealPath(resolvedPath);
        if (!isSubpath(plansDir, realPath)) {
            return `Access denied: plan path must be within the designated plans directory.`;
        }
        return null;
    }
    createInvocation(params, messageBus, toolName, toolDisplayName) {
        return new ExitPlanModeInvocation(params, messageBus, toolName, toolDisplayName, this.config);
    }
    getSchema(modelId) {
        const plansDir = this.config.storage.getPlansDir();
        return resolveToolDeclaration(getExitPlanModeDefinition(plansDir), modelId);
    }
}
export class ExitPlanModeInvocation extends BaseToolInvocation {
    config;
    confirmationOutcome = null;
    approvalPayload = null;
    planValidationError = null;
    constructor(params, messageBus, toolName, toolDisplayName, config) {
        super(params, messageBus, toolName, toolDisplayName);
        this.config = config;
    }
    async shouldConfirmExecute(abortSignal) {
        const resolvedPlanPath = this.getResolvedPlanPath();
        const pathError = await validatePlanPath(this.params.plan_path, this.config.storage.getPlansDir(), this.config.getTargetDir());
        if (pathError) {
            this.planValidationError = pathError;
            return false;
        }
        const contentError = await validatePlanContent(resolvedPlanPath);
        if (contentError) {
            this.planValidationError = contentError;
            return false;
        }
        const decision = await this.getMessageBusDecision(abortSignal);
        if (decision === 'deny') {
            throw new Error(`Tool execution for "${this._toolDisplayName || this._toolName}" denied by policy.`);
        }
        if (decision === 'allow') {
            // If policy is allow, auto-approve with default settings and execute.
            this.confirmationOutcome = ToolConfirmationOutcome.ProceedOnce;
            this.approvalPayload = {
                approved: true,
                approvalMode: this.getAllowApprovalMode(),
            };
            return false;
        }
        // decision is 'ask_user'
        return {
            type: 'exit_plan_mode',
            title: 'Plan Approval',
            planPath: resolvedPlanPath,
            onConfirm: async (outcome, payload) => {
                this.confirmationOutcome = outcome;
                if (payload && 'approved' in payload) {
                    this.approvalPayload = payload;
                }
            },
        };
    }
    getDescription() {
        return `Requesting plan approval for: ${this.params.plan_path}`;
    }
    /**
     * Returns the resolved plan path.
     * Note: Validation is done in validateToolParamValues, so this assumes the path is valid.
     */
    getResolvedPlanPath() {
        return path.resolve(this.config.getTargetDir(), this.params.plan_path);
    }
    async execute(_signal) {
        const resolvedPlanPath = this.getResolvedPlanPath();
        if (this.planValidationError) {
            return {
                llmContent: this.planValidationError,
                returnDisplay: 'Error: Invalid plan',
            };
        }
        if (this.confirmationOutcome === ToolConfirmationOutcome.Cancel) {
            return {
                llmContent: 'User cancelled the plan approval dialog. The plan was not approved and you are still in Plan Mode.',
                returnDisplay: 'Cancelled',
            };
        }
        // When a user policy grants `allow` for exit_plan_mode, the scheduler
        // skips the confirmation phase entirely and shouldConfirmExecute is never
        // called, leaving approvalPayload null.
        const payload = this.approvalPayload ?? {
            approved: true,
            approvalMode: this.getAllowApprovalMode(),
        };
        if (payload.approved) {
            const newMode = payload.approvalMode ?? ApprovalMode.DEFAULT;
            if (newMode === ApprovalMode.PLAN) {
                throw new Error(`Unexpected approval mode: ${newMode}`);
            }
            this.config.setApprovalMode(newMode);
            this.config.setApprovedPlanPath(resolvedPlanPath);
            logPlanExecution(this.config, new PlanExecutionEvent(newMode));
            const exitMessage = getPlanModeExitMessage(newMode);
            return {
                llmContent: `${exitMessage}

The approved implementation plan is stored at: ${resolvedPlanPath}
Read and follow the plan strictly during implementation.`,
                returnDisplay: `Plan approved: ${resolvedPlanPath}`,
            };
        }
        else {
            const feedback = payload?.feedback?.trim();
            if (feedback) {
                return {
                    llmContent: `Plan rejected. User feedback: ${feedback}

The plan is stored at: ${resolvedPlanPath}
Revise the plan based on the feedback.`,
                    returnDisplay: `Feedback: ${feedback}`,
                };
            }
            else {
                return {
                    llmContent: `Plan rejected. No feedback provided.

The plan is stored at: ${resolvedPlanPath}
Ask the user for specific feedback on how to improve the plan.`,
                    returnDisplay: 'Rejected (no feedback)',
                };
            }
        }
    }
    /**
     * Determines the approval mode to switch to when plan mode is exited via a policy ALLOW.
     * In non-interactive environments, this defaults to YOLO to allow automated execution.
     */
    getAllowApprovalMode() {
        if (!this.config.isInteractive()) {
            // For non-interactive environment requires minimal user action, exit as YOLO mode for plan implementation.
            return ApprovalMode.YOLO;
        }
        // By default, YOLO mode in interactive environment cannot enter/exit plan mode.
        // Always exit plan mode and move to default approval mode if exit_plan_mode tool is configured with allow decision.
        return ApprovalMode.DEFAULT;
    }
}
//# sourceMappingURL=exit-plan-mode.js.map