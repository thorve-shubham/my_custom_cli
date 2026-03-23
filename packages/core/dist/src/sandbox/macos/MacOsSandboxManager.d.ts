/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { type SandboxManager, type GlobalSandboxOptions, type SandboxRequest, type SandboxedCommand } from '../../services/sandboxManager.js';
/**
 * A SandboxManager implementation for macOS that uses Seatbelt.
 */
export declare class MacOsSandboxManager implements SandboxManager {
    private readonly options;
    constructor(options: GlobalSandboxOptions);
    prepareCommand(req: SandboxRequest): Promise<SandboxedCommand>;
    /**
     * Builds the arguments array for sandbox-exec using a strict allowlist profile.
     * It relies on parameters passed to sandbox-exec via the -D flag to avoid
     * string interpolation vulnerabilities, and normalizes paths against symlink escapes.
     *
     * Returns arguments up to the end of sandbox-exec configuration (e.g. ['-p', '<profile>', '-D', ...])
     * Does not include the final '--' separator or the command to run.
     */
    private buildSeatbeltArgs;
    /**
     * Resolves symlinks for a given path to prevent sandbox escapes.
     * If a file does not exist (ENOENT), it recursively resolves the parent directory.
     * Other errors (e.g. EACCES) are re-thrown.
     */
    private tryRealpath;
}
