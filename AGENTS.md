# Interrogation Room: notes for coding agents

- Vite + React SPA in `src/`, file-based routes via generouted in `src/pages/`.
- Hosted on a Cloudflare Worker: `worker/index.ts` serves `dist/client` and `POST /api/actions/:name`, which dispatches to `src/game/server/actions.ts`.
- Text: Gemini REST API (`src/game/server/llm.ts`). Photos: Workers AI FLUX via the `AI` binding (`src/game/server/media.ts`). Voices: browser speech synthesis (`src/game/ui/useVoice.ts`). Everything is on free tiers.
- Server modules use `.js` extensions on relative imports. Keep that when adding imports there.
- Secrets are Worker secrets (see README). Never commit them; `.env*` and `.dev.vars` are gitignored.
- Checks: `npm run type-check`, `npm test`, `npm run build`.
- Usage limits live in `src/game/server/quota.ts` and fail closed without Redis.
