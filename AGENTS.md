# Interrogation Room: notes for coding agents

- Vite + React SPA in `src/`, file-based routes via generouted in `src/pages/`.
- The backend is one Vercel function, `api/actions/[name].ts`, which dispatches to `src/game/server/actions.ts`.
- Server modules under `src/game/server/` and `api/` use `.js` extensions on relative imports (Vercel runs them as Node ESM). Keep that when adding imports there.
- Secrets and keys are environment variables (see README "Deploy on Vercel"). Never commit them; `.env*` is gitignored.
- Hosting: Vercel (vercel.json, api/) or Cloudflare Pages (wrangler.toml, functions/, public/_redirects). Both run the same handler.
- Checks: `npm run type-check`, `npm test`, `npm run build`.
- Spend limits live in `src/game/server/quota.ts` and fail closed without Redis.
