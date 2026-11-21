/**
 * Integration Billing Config
 *
 * Configure who pays for each integration's API calls.
 *
 * - 'developer': The app owner pays (default).
 * - 'user': The calling user pays.
 *
 * Every integration requires a signed-in caller. Set `anonymous: true` on a
 * 'developer' integration to let signed-out visitors call it too — the owner
 * then pays for anyone who can reach the app.
 *
 * `serverOnly: true` (added for this app) closes the generic browser proxy at
 * /api/integrations/<name>/<endpoint> for that integration. Without it, any
 * signed-in player could POST an arbitrary body — any model, any prompt, any
 * text — and bill the owner. With it, the integration is reachable only from
 * server actions (src/actions), which build their own prompts and meter spend.
 *
 * IMPORTANT: any integration backed by per-user connected accounts (Google,
 * Composio) must be 'user' — the api-worker resolves the account from the
 * JWT subject.
 */

export const integrations: Record<
  string,
  { billing: 'developer' | 'user'; anonymous?: boolean; serverOnly?: boolean }
> = {
  google: { billing: 'user' },
  composio: { billing: 'user' },
  // The three integrations the game uses. Owner-billed so players don't need
  // their own credits; server-only so the browser can't spend them directly.
  anthropic: { billing: 'developer', serverOnly: true },
  gemini: { billing: 'developer', serverOnly: true },
  elevenlabs: { billing: 'developer', serverOnly: true },
}
