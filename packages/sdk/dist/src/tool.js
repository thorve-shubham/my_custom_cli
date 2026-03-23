/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { BaseDeclarativeTool, BaseToolInvocation, Kind, } from '@google/gemini-cli-core';
export { z };
export class ModelVisibleError extends Error {
    constructor(message) {
        super(message instanceof Error ? message.message : message);
        this.name = 'ModelVisibleError';
    }
}
class SdkToolInvocation extends BaseToolInvocation {
    action;
    context;
    sendErrorsToModel;
    constructor(params, messageBus, action, context, toolName, sendErrorsToModel = false) {
        super(params, messageBus, toolName);
        this.action = action;
        this.context = context;
        this.sendErrorsToModel = sendErrorsToModel;
    }
    getDescription() {
        return `Executing ${this._toolName}...`;
    }
    async execute(_signal, _updateOutput) {
        try {
            const result = await this.action(this.params, this.context);
            const output = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
            return {
                llmContent: output,
                returnDisplay: output,
            };
        }
        catch (error) {
            if (this.sendErrorsToModel || error instanceof ModelVisibleError) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                return {
                    llmContent: `Error: ${errorMessage}`,
                    returnDisplay: `Error: ${errorMessage}`,
                    error: {
                        message: errorMessage,
                    },
                };
            }
            throw error;
        }
    }
}
export class SdkTool extends BaseDeclarativeTool {
    definition;
    context;
    constructor(definition, messageBus, _agent, context) {
        super(definition.name, definition.name, definition.description, Kind.Other, zodToJsonSchema(definition.inputSchema), messageBus);
        this.definition = definition;
        this.context = context;
    }
    bindContext(context) {
        return new SdkTool(this.definition, this.messageBus, undefined, context);
    }
    createInvocationWithContext(params, messageBus, context, toolName) {
        return new SdkToolInvocation(params, messageBus, this.definition.action, context || this.context, toolName || this.name, this.definition.sendErrorsToModel);
    }
    createInvocation(params, messageBus, toolName) {
        return new SdkToolInvocation(params, messageBus, this.definition.action, this.context, toolName || this.name, this.definition.sendErrorsToModel);
    }
}
export function tool(definition, action) {
    return {
        ...definition,
        action,
    };
}
//# sourceMappingURL=tool.js.map