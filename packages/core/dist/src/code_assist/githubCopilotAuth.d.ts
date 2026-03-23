/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
/**
 * Exchanges a GitHub PAT for a short-lived GitHub Copilot API token.
 *
 * The result is cached in memory and automatically invalidated 5 minutes
 * before it expires so callers always get a valid token.
 *
 * @param githubPat - A GitHub Personal Access Token whose account has
 *   Copilot access (via an individual subscription or org seat).
 * @throws {FatalAuthenticationError} if the PAT is invalid, expired, or
 *   the account does not have a Copilot subscription.
 */
export declare function getCopilotToken(githubPat: string): Promise<string>;
/**
 * Clears the Copilot token cache.
 * Exported for test isolation only — do not call in production code.
 */
export declare function clearGitHubCopilotAuthCacheForTesting(): void;
