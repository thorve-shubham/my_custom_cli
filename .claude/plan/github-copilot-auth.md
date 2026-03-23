# Plan: GitHub Copilot Auth Integration (PAT)

**Goal:** ADD GitHub Copilot as a new auth option alongside existing Gemini auth
methods. User provides a GitHub PAT via `GITHUB_TOKEN` env var.
Nothing existing is removed or replaced.

**Status:** Planning — not started

---

## How It Works

```
1. User sets GITHUB_TOKEN=ghp_xxx in .env or shell

2. CLI detects GITHUB_TOKEN → selects AuthType.GITHUB_COPILOT

3. Exchange GitHub PAT for short-lived Copilot token:
   GET https://api.github.com/copilot_internal/v2/token
   Header: Authorization: token <github_pat>
   → { token: "tid=...", expires_at: <unix_timestamp> }
   → Cache in memory via createCache(). Auto-refresh before expiry.

4. Call Copilot API (OpenAI-compatible):
   POST https://api.githubcopilot.com/chat/completions
   Headers:
     Authorization: Bearer <copilot_token>
     Editor-Version: vscode/1.85.0
     Editor-Plugin-Version: copilot-chat/0.12.0
     Copilot-Integration-Id: vscode-chat
     Content-Type: application/json
   Body: { model, messages, stream, tools, temperature, max_tokens }
```

---

## Project Patterns to Follow

| Pattern | How it's done in this project |
|---------|-------------------------------|
| **License header** | `/** @license\n * Copyright 2025 Google LLC\n * SPDX-License-Identifier: Apache-2.0\n */` on every file |
| **User-facing messages** | `coreEvents.emit(CoreEvent.UserFeedback, { severity: 'info', message })` — never `console.log` |
| **Debug logging** | `debugLogger.log/debug/warn/error(...)` |
| **Auth errors** | `throw new FatalAuthenticationError('...')` |
| **Caching** | `createCache<K, V>({ storage: 'map', defaultTtl: N })` from `../utils/cache.js` |
| **HTTP calls** | `node-fetch-native` (already a project dependency) |
| **Imports** | `.js` extension on all local imports — ESM convention |
| **Exports** | Named exports only, no `default` export |
| **Test isolation** | Export a `resetXxxForTesting()` that clears module-level state |

---

## Files to Create

### 1. `packages/core/src/code_assist/githubCopilotAuth.ts`

Handles PAT validation and Copilot token exchange + caching.

```typescript
// Key exports:
export async function getCopilotToken(githubPat: string): Promise<string>
// Exchanges PAT for Copilot token. Cached in memory. Auto-refreshes before expiry.
// Throws FatalAuthenticationError if PAT is invalid or no Copilot subscription.

export function clearGitHubCopilotAuthCacheForTesting(): void
// Clears module-level cache. Test isolation only.
```

Implementation notes:
- Use `node-fetch-native` for the exchange HTTP call
- Cache using `createCache()` with TTL = `(expires_at * 1000) - Date.now() - 5min`
- Cache key: the PAT itself (it's already a secret, only lives in memory)
- On non-200 response: throw `FatalAuthenticationError` with a clear message
  (e.g. "GitHub PAT is invalid or does not have Copilot access")

### 2. `packages/core/src/core/copilotContentGenerator.ts`

Implements `ContentGenerator` interface. Pure translation layer — no auth logic here.

```typescript
// Key export (mirrors createCodeAssistContentGenerator pattern in codeAssist.ts):
export async function createCopilotContentGenerator(
  config: Config,
): Promise<ContentGenerator>
```

**Request translation (Gemini → OpenAI):**

| Gemini | OpenAI |
|--------|--------|
| `systemInstruction.parts[0].text` | `messages[0]` with `role: "system"` |
| `contents[].role: "user"` | `messages[].role: "user"` |
| `contents[].role: "model"` | `messages[].role: "assistant"` |
| `contents[].parts[].text` | `messages[].content` (string) |
| `contents[].parts[].functionCall` | assistant message with `tool_calls: [{ id, type: "function", function: { name, arguments } }]` |
| `contents[].parts[].functionResponse` | `{ role: "tool", tool_call_id, content }` message |
| `tools[].functionDeclarations[]` | `tools[]: [{ type: "function", function: { name, description, parameters } }]` |
| `generationConfig.temperature` | `temperature` |
| `generationConfig.maxOutputTokens` | `max_tokens` |

**Response translation (OpenAI → Gemini):**

| OpenAI | Gemini |
|--------|--------|
| `choices[0].message.content` | `candidates[0].content.parts[0].text` |
| `choices[0].message.tool_calls[]` | `candidates[0].content.parts[].functionCall` |
| `choices[0].finish_reason: "stop"` | `candidates[0].finishReason: "STOP"` |
| `choices[0].finish_reason: "tool_calls"` | `candidates[0].finishReason: "STOP"` |
| `usage.prompt_tokens` | `usageMetadata.promptTokenCount` |
| `usage.completion_tokens` | `usageMetadata.candidatesTokenCount` |

**Streaming (`generateContentStream`):**
- Copilot uses SSE: `data: {"choices":[{"delta":{...}}]}\n\n`
- Parse each `data:` line, translate delta to `GenerateContentResponse` chunk
- Buffer partial tool call `arguments` across chunks (OpenAI streams them in pieces)
- Yield each chunk from the async generator

**`countTokens`:** Return `{ totalTokens: Math.ceil(totalTextLength / 4) }` — approximation.

**`embedContent`:** `throw new Error('embedContent is not supported with GitHub Copilot auth')`

**Model:** `process.env['COPILOT_MODEL'] ?? 'gpt-4o'` — ignore Gemini model names from config.

---

## Files to Modify

### 3. `packages/core/src/core/contentGenerator.ts`

Add to `AuthType` enum:
```typescript
GITHUB_COPILOT = 'github-copilot',
```

Add to `getAuthTypeFromEnv()` after existing checks:
```typescript
if (process.env['GITHUB_TOKEN']) {
  return AuthType.GITHUB_COPILOT;
}
```

Add to `createContentGeneratorConfig()`:
```typescript
if (authType === AuthType.GITHUB_COPILOT) {
  return { authType, proxy: config?.getProxy() };
}
```

Add to `createContentGenerator()` factory before the final `throw`:
```typescript
if (config.authType === AuthType.GITHUB_COPILOT) {
  const { createCopilotContentGenerator } = await import('./copilotContentGenerator.js');
  return new LoggingContentGenerator(
    await createCopilotContentGenerator(gcConfig),
    gcConfig,
  );
}
```

### 4. `packages/cli/src/config/auth.ts`

Add case to `validateAuthMethod()`:
```typescript
if (authMethod === AuthType.GITHUB_COPILOT) {
  if (!process.env['GITHUB_TOKEN']) {
    return (
      'When using GitHub Copilot, you must specify the GITHUB_TOKEN environment variable.\n' +
      'Update your environment and try again (no reload needed if using .env)!'
    );
  }
  return null;
}
```

### 5. `packages/cli/src/validateNonInterActiveAuth.ts`

Update the error message to mention `GITHUB_TOKEN`:
```
'...GEMINI_API_KEY, GOOGLE_GENAI_USE_VERTEXAI, GOOGLE_GENAI_USE_GCA, GITHUB_TOKEN'
```

---

## Implementation Order

1. [ ] **Step 1** — Read before coding:
       `oauth2.ts`, `apiKeyCredentialStorage.ts`, `codeAssist.ts`, `utils/cache.ts`, `utils/errors.ts`

2. [ ] **Step 2** — Create `githubCopilotAuth.ts`

3. [ ] **Step 3** — Create `copilotContentGenerator.ts`
       - Non-streaming `generateContent` first
       - Then `generateContentStream`
       - Then tool use translation

4. [ ] **Step 4** — Modify `contentGenerator.ts`

5. [ ] **Step 5** — Modify `auth.ts` + `validateNonInterActiveAuth.ts`

6. [ ] **Step 6** — Manual E2E test:
       `GITHUB_TOKEN=ghp_xxx npm run start` → ask a question → verify tool use works

---

## Environment Variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `GITHUB_TOKEN` | Yes | GitHub PAT with Copilot access |
| `COPILOT_MODEL` | No | Override model (default: `gpt-4o`) |

---

## What Is NOT Changing

- All existing Gemini/Google auth methods
- All CLI tools (read, write, shell, grep, etc.)
- Agent loop, UI, MCP, sandbox, telemetry

---

*Last updated: 2026-03-23*
*Next action: Step 1 — read reference files, then start Step 2*
