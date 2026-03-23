/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { ShellExecutionService, ShellTool, } from '@google/gemini-cli-core';
export class SdkAgentShell {
    config;
    constructor(config) {
        this.config = config;
    }
    async exec(command, options) {
        const cwd = options?.cwd || this.config.getWorkingDir();
        const abortController = new AbortController();
        // Use ShellTool to check policy
        const loopContext = this.config;
        const shellTool = new ShellTool(this.config, loopContext.messageBus);
        try {
            const invocation = shellTool.build({
                command,
                dir_path: cwd,
            });
            const confirmation = await invocation.shouldConfirmExecute(abortController.signal);
            if (confirmation) {
                throw new Error('Command execution requires confirmation but no interactive session is available.');
            }
        }
        catch (error) {
            return {
                output: '',
                stdout: '',
                stderr: '',
                exitCode: 1,
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
        const handle = await ShellExecutionService.execute(command, cwd, () => { }, // No-op output event handler for now
        abortController.signal, false, // shouldUseNodePty: false for headless execution
        this.config.getShellExecutionConfig());
        const result = await handle.result;
        return {
            output: result.output,
            stdout: result.output, // ShellExecutionService combines stdout/stderr usually
            stderr: '', // ShellExecutionService currently combines, so stderr is empty or mixed
            exitCode: result.exitCode,
        };
    }
}
//# sourceMappingURL=shell.js.map