/**
 * Cloudflare Worker entry. Static files come from dist/client (see the
 * [assets] block in wrangler.toml); this script runs only for /api/* and for
 * paths with no matching file. With nodejs_compat and a compatibility date
 * from 2025-04-01 on, process.env is filled from the Worker's variables and
 * secrets. Bindings (like AI) are not, so the AI binding is passed in.
 */

import { POST } from '../src/game/server/http.js'
import { setAiBinding } from '../src/game/server/media.js'

interface Env {
  ASSETS: { fetch(input: Request | string): Promise<Response> }
  /** Workers AI, used for the photos (no API key). */
  AI: { run(model: string, input: Record<string, unknown>): Promise<unknown> }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/api/actions/')) {
      if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405 })
      setAiBinding(env.AI)
      // The shared handler reads x-real-ip; Cloudflare's equivalent is cf-connecting-ip.
      const headers = new Headers(request.headers)
      const ip = request.headers.get('cf-connecting-ip')
      if (ip) headers.set('x-real-ip', ip)
      return POST(new Request(request, { headers }))
    }
    if (url.pathname.startsWith('/api/')) return new Response('Not Found', { status: 404 })

    // Client-side routes (/play, /how-it-works, …) get the empty app shell,
    // not the prerendered landing page. `/_spa` is _spa.html (.html is implied).
    if (request.method === 'GET' || request.method === 'HEAD') {
      const shell = await env.ASSETS.fetch(new Request(new URL('/_spa', url), request))
      return new Response(shell.body, { status: 200, headers: shell.headers })
    }
    return new Response('Not Found', { status: 404 })
  },
}
