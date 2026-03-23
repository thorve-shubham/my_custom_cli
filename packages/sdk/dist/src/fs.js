/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import fs from 'node:fs/promises';
export class SdkAgentFilesystem {
    config;
    constructor(config) {
        this.config = config;
    }
    async readFile(path) {
        const error = this.config.validatePathAccess(path, 'read');
        if (error) {
            // For now, if access is denied, we can either throw or return null.
            // Returning null makes sense for "file not found or readable".
            return null;
        }
        try {
            return await fs.readFile(path, 'utf-8');
        }
        catch {
            return null;
        }
    }
    async writeFile(path, content) {
        const error = this.config.validatePathAccess(path, 'write');
        if (error) {
            throw new Error(error);
        }
        await fs.writeFile(path, content, 'utf-8');
    }
}
//# sourceMappingURL=fs.js.map