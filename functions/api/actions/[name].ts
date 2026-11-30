/**
 * Cloudflare Pages Function for POST /api/actions/:name. It reuses the same
 * handler as the Vercel function. With nodejs_compat and a compatibility date
 * from 2025-04-01 on (wrangler.toml), Cloudflare fills process.env from the
 * project's variables and secrets, so the server code runs unchanged.
 */

import { POST } from '../../../api/actions/[name].js'

export const onRequestPost = ({ request }: { request: Request }) => {
  // Vercel sets x-real-ip; Cloudflare's equivalent is cf-connecting-ip.
  const ip = request.headers.get('cf-connecting-ip')
  if (!ip) return POST(request)
  const headers = new Headers(request.headers)
  headers.set('x-real-ip', ip)
  return POST(new Request(request, { headers }))
}
