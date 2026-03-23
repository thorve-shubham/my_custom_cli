# Session 01 — GitHub Copilot Auth Implementation

**Date:** 2026-03-23
**Status:** Implementation complete — ready for manual testing

---

## What Was Done

### Files Created

#### `packages/core/src/code_assist/githubCopilotAuth.ts`
- Exchanges a GitHub PAT for a short-lived Copilot API token
- Uses the project's `createCache()` utility with per-entry TTL (expires 5 min before token expiry)
- Uses the global `fetch` (Node.js built-in, consistent with rest of codebase)
- Throws `FatalAuthenticationError` with clear messages for 401 (bad PAT), 403 (no Copilot seat), and network failures
- Exports `clearGitHubCopilotAuthCacheForTesting()` for test isolation

#### `packages/core/src/core/copilotContentGenerator.ts`
- Implements the `ContentGenerator` interface against `api.githubcopilot.com/chat/completions`
- **Format translation:** Gemini `GenerateContentParameters` ↔ OpenAI chat completions format
  - `systemInstruction` → `{ role: "system" }` message
  - `role: "model"` → `role: "assistant"`
  - `functionCall` parts → `tool_calls` on assistant messages (with generated IDs `call_0`, `call_1`, …)
  - `functionResponse` parts → `{ role: "tool" }` messages (matched to preceding calls by position)
  - `tools[].functionDeclarations` → OpenAI `tools[].function`
- **`generateContent`**: non-streaming, builds full response then translates
- **`generateContentStream`**: SSE parsing — yields text deltas immediately, buffers tool call argument fragments, emits final chunk with complete tool calls
- **`countTokens`**: approximation (`text.length / 4`) — no native API on Copilot
- **`embedContent`**: throws — not supported by Copilot
- Model resolved from `COPILOT_MODEL` env var, defaults to `gpt-4o`
- PAT is validated eagerly at startup (calls `getCopilotToken` in the factory)
- Uses `new GenerateContentResponse()` (class, not plain object) — matches pattern in `converter.ts`

### Files Modified (UI)

#### `packages/cli/src/ui/auth/AuthDialog.tsx`
- Added `GitHub Copilot (GITHUB_TOKEN)` entry to the auth selection items array
- Added auto-selection logic: if `GITHUB_TOKEN` env var is set, the dialog defaults to GitHub Copilot (checked before `GEMINI_API_KEY` so it takes priority when both are set)

### Files Modified (Backend)

#### `packages/core/src/core/contentGenerator.ts`
- Added `GITHUB_COPILOT = 'github-copilot'` to `AuthType` enum
- Added `GITHUB_TOKEN` check to `getAuthTypeFromEnv()` (checked last, after all Google auth methods)
- Added `GITHUB_COPILOT` case to `createContentGeneratorConfig()` (returns config with just `authType`)
- Added `GITHUB_COPILOT` case to `createContentGenerator()` factory (dynamic import of `copilotContentGenerator.ts`, wrapped in `LoggingContentGenerator`)

#### `packages/cli/src/config/auth.ts`
- Added `GITHUB_COPILOT` case to `validateAuthMethod()` — checks `GITHUB_TOKEN` is set, returns error string if not

#### `packages/cli/src/validateNonInterActiveAuth.ts`
- Updated error message to include `GITHUB_TOKEN` in the list of valid env vars

---

## How to Test

```bash
# Add to packages/cli/.env or root .env:
GITHUB_TOKEN=ghp_your_token_here

# Run the CLI:
npm run start

# Verify:
# 1. CLI starts without auth errors
# 2. Ask a question — should get a response from GPT-4o
# 3. Ask it to read a file — tool use (functionCall/functionResponse) should work
# 4. Second run should use cached Copilot token (check debug logs with DEBUG=1)
```

To use a different model:
```bash
GITHUB_TOKEN=ghp_xxx COPILOT_MODEL=gpt-4o-mini npm run start
```

---

## Known Limitations

- `embedContent` throws — not used by any CLI tools so no impact
- Token count is approximate — used for display/telemetry only, not critical
- The Copilot internal API (`/copilot_internal/v2/token`) is unofficial — GitHub
  hasn't documented it for third-party use. Works today but could change.

---

## What's Next (if needed)

- Add unit tests for `githubCopilotAuth.ts` and `copilotContentGenerator.ts`
- Handle `COPILOT_MODEL` validation (warn on unrecognised model names)
- Consider supporting `o3-mini` / `o1` for reasoning-heavy tasks via env var
