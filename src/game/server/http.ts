/**
 * POST /api/actions/:name — the game's only server endpoint (called from
 * worker/index.ts). The body is the action's JSON params; the response is
 * { success, data } or { success: false, error }.
 */

import { actions } from './actions.js'

const MAX_BODY_BYTES = 200_000

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

/** worker/index.ts copies Cloudflare's cf-connecting-ip into x-real-ip. */
function clientIp(request: Request): string {
  const real = request.headers.get('x-real-ip')
  if (real) return real.trim()
  const forwarded = request.headers.get('x-forwarded-for')
  return forwarded?.split(',')[0]?.trim() || 'unknown'
}

export async function POST(request: Request): Promise<Response> {
  const name = new URL(request.url).pathname.split('/').pop() ?? ''
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined
  if (!action) return json({ success: false, error: 'Unknown action.' }, 404)

  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) return json({ success: false, error: 'Request too large.' }, 413)
  let params: unknown
  try {
    params = raw ? JSON.parse(raw) : {}
  } catch {
    return json({ success: false, error: 'Malformed request.' }, 400)
  }
  if (!params || typeof params !== 'object' || Array.isArray(params)) {
    return json({ success: false, error: 'Malformed request.' }, 400)
  }

  const result = await action({ ip: clientIp(request), params: params as Record<string, unknown> })
  return json(result)
}
