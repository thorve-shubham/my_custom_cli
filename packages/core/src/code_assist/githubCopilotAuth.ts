/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { createCache } from '../utils/cache.js';
import { FatalAuthenticationError } from '../utils/errors.js';
import { debugLogger } from '../utils/debugLogger.js';

const COPILOT_TOKEN_EXCHANGE_URL =
  'https://api.github.com/copilot_internal/v2/token';

interface CopilotTokenResponse {
  token: string;
  expires_at: number; // unix timestamp in seconds
}

// Cache: GitHub PAT → short-lived Copilot token.
// TTL is set per-entry based on the expires_at from the exchange response.
const copilotTokenCache = createCache<string, string>({ storage: 'map' });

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
export async function getCopilotToken(githubPat: string): Promise<string> {
  const cached = copilotTokenCache.get(githubPat);
  if (cached !== undefined) {
    debugLogger.debug('Using cached Copilot token.');
    return cached;
  }

  debugLogger.log('Exchanging GitHub PAT for Copilot token...');

  let response: Response;
  try {
    response = await fetch(COPILOT_TOKEN_EXCHANGE_URL, {
      headers: {
        Authorization: `token ${githubPat}`,
        'User-Agent': 'gemini-cli',
        Accept: 'application/json',
      },
    });
  } catch (err) {
    throw new FatalAuthenticationError(
      `Failed to reach GitHub API: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new FatalAuthenticationError(
        'GitHub PAT is invalid or expired. Please update your GITHUB_TOKEN.',
      );
    }
    if (response.status === 403) {
      throw new FatalAuthenticationError(
        'GitHub account does not have Copilot access. ' +
          'Ensure your org has GitHub Copilot enabled for your account.',
      );
    }
    throw new FatalAuthenticationError(
      `Failed to get Copilot token: HTTP ${response.status} ${response.statusText}`,
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const data: CopilotTokenResponse = await response.json();

  // Compute TTL: time until expiry minus a 5-minute safety buffer.
  const ttl = Math.max(0, data.expires_at * 1000 - Date.now() - 5 * 60 * 1000);

  copilotTokenCache.set(githubPat, data.token, ttl);
  debugLogger.log('Copilot token obtained and cached successfully.');

  return data.token;
}

/**
 * Clears the Copilot token cache.
 * Exported for test isolation only — do not call in production code.
 */
export function clearGitHubCopilotAuthCacheForTesting(): void {
  copilotTokenCache.clear();
}
