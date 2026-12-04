/**
 * Daily spend limits, counted per visitor IP in Upstash Redis.
 *
 * The game itself is stateless (sealed tokens, no case database), but a
 * stateless design can't stop someone clicking "new case" in a loop and
 * burning through the free AI allowances. So each AI action increments a
 * per-IP, per-UTC-day counter, and new cases also count against a site-wide
 * daily cap (IPs are cheap to rotate).
 *
 * Reads UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN (or the KV_REST_API_*
 * names some integrations set).
 * Fails closed: if the counter can't be reached, the action doesn't spend.
 */

export const DAILY_LIMITS = {
  cases: 6,
  questions: 150,
  images: 28,
  verdicts: 10,
} as const

export type Meter = keyof typeof DAILY_LIMITS

export type QuotaResult = { ok: true } | { ok: false; error: string }

const GLOBAL_DAILY_CASES_DEFAULT = 50

function redisConfig(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
  return url && token ? { url: url.replace(/\/$/, ''), token } : null
}

/** INCR each key (expiring after two days) and return the new counts. */
async function increment(keys: string[]): Promise<number[] | null> {
  const cfg = redisConfig()
  if (!cfg) {
    console.warn('[quota] Redis is not configured (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).')
    return null
  }
  const commands = keys.flatMap((k) => [
    ['INCR', k],
    ['EXPIRE', k, '172800'],
  ])
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
    })
    if (!res.ok) {
      console.warn(`[quota] Redis ${res.status}`)
      return null
    }
    const results = (await res.json()) as Array<{ result?: unknown; error?: string }>
    return keys.map((_, i) => Number(results[i * 2]?.result))
  } catch (err) {
    console.warn(`[quota] Redis unreachable: ${err instanceof Error ? err.message : String(err)}`)
    return null
  }
}

export async function spend(ip: string, meter: Meter): Promise<QuotaResult> {
  const day = new Date().toISOString().slice(0, 10)
  const keys = [`ir:${day}:${meter}:${ip}`]
  if (meter === 'cases') keys.push(`ir:${day}:cases:all`)

  const counts = await increment(keys)
  if (!counts || counts.some((n) => !Number.isFinite(n))) {
    return { ok: false, error: 'Could not record usage. Try again in a moment.' }
  }
  if (counts[0] > DAILY_LIMITS[meter]) {
    return {
      ok: false,
      error: `Daily limit reached for ${meter} (${DAILY_LIMITS[meter]}/day). The precinct reopens at midnight UTC.`,
    }
  }
  if (meter === 'cases') {
    const cap = Number(process.env.GLOBAL_DAILY_CASES) || GLOBAL_DAILY_CASES_DEFAULT
    if (counts[1] > cap) {
      return { ok: false, error: 'The precinct has closed every case it can for today. Come back after midnight UTC.' }
    }
  }
  return { ok: true }
}

/** Give back one unit (e.g. a new case the AI failed to write). Best effort. */
export async function refund(ip: string, meter: Meter): Promise<void> {
  const cfg = redisConfig()
  if (!cfg) return
  const day = new Date().toISOString().slice(0, 10)
  const keys = [`ir:${day}:${meter}:${ip}`]
  if (meter === 'cases') keys.push(`ir:${day}:cases:all`)
  try {
    await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(keys.map((k) => ['DECR', k])),
    })
  } catch {
    // Not worth failing the request over.
  }
}
