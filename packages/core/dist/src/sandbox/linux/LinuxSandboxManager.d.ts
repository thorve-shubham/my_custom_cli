/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { type SandboxManager, type GlobalSandboxOptions, type SandboxRequest, type SandboxedCommand } from '../../services/sandboxManager.js';
/**
 * A SandboxManager implementation for Linux that uses Bubblewrap (bwrap).
 */
export declare class LinuxSandboxManager implements SandboxManager {
    private readonly options;
    constructor(options: GlobalSandboxOptions);
    prepareCommand(req: SandboxRequest): Promise<SandboxedCommand>;
}
