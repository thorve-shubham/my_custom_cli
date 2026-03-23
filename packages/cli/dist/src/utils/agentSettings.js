/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { enableFeature, disableFeature, } from './featureToggleUtils.js';
const agentStrategy = {
    needsEnabling: (settings, scope, agentName) => {
        const agentOverrides = settings.forScope(scope).settings.agents?.overrides;
        return agentOverrides?.[agentName]?.enabled !== true;
    },
    enable: (settings, scope, agentName) => {
        settings.setValue(scope, `agents.overrides.${agentName}.enabled`, true);
    },
    isExplicitlyDisabled: (settings, scope, agentName) => {
        const agentOverrides = settings.forScope(scope).settings.agents?.overrides;
        return agentOverrides?.[agentName]?.enabled === false;
    },
    disable: (settings, scope, agentName) => {
        settings.setValue(scope, `agents.overrides.${agentName}.enabled`, false);
    },
};
/**
 * Enables an agent by setting `agents.overrides.<agentName>.enabled` to `true`
 * in available writable scopes (User and Workspace).
 */
export function enableAgent(settings, agentName) {
    const { featureName, ...rest } = enableFeature(settings, agentName, agentStrategy);
    return {
        ...rest,
        agentName: featureName,
    };
}
/**
 * Disables an agent by setting `agents.overrides.<agentName>.enabled` to `false`
 * in the specified scope.
 */
export function disableAgent(settings, agentName, scope) {
    const { featureName, ...rest } = disableFeature(settings, agentName, scope, agentStrategy);
    return {
        ...rest,
        agentName: featureName,
    };
}
//# sourceMappingURL=agentSettings.js.map