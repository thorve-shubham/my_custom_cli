/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
export function createMockSandboxConfig(overrides) {
    return {
        enabled: true,
        allowedPaths: [],
        networkAccess: false,
        ...overrides,
    };
}
//# sourceMappingURL=mock-utils.js.map