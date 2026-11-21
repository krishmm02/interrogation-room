/**
 * Per-detective daily spend meter.
 *
 * The game itself is stateless (sealed tokens, no case database), but a
 * stateless design can't stop someone replaying the "new case" button in a
 * loop on the owner's credits. So this is the single piece of persisted state:
 * one counter row per user per UTC day in the app's built-in RecordRoom
 * (Durable Object SQLite). The `usage_meter` collection grants no client
 * permissions, so only server actions (RBAC-bypassing `tools`) can touch it.
 */

import type { ActionTools } from 'deepspace/worker'

export const DAILY_LIMITS = {
  cases: 6,
  questions: 150,
  images: 28,
  speech: 150,
  verdicts: 10,
} as const

export type Meter = keyof typeof DAILY_LIMITS

export type QuotaResult = { ok: true } | { ok: false; error: string }

export async function spend(tools: ActionTools, userId: string, meter: Meter): Promise<QuotaResult> {
  const day = new Date().toISOString().slice(0, 10)
  const id = `${userId}:${day}`
  const existing = await tools.get('usage_meter', id)
  const row = existing.success
    ? ((existing.data as { record?: { data?: Record<string, unknown> } }).record?.data ?? {})
    : {}
  const used = Number(row[meter] ?? 0)
  if (used >= DAILY_LIMITS[meter]) {
    return {
      ok: false,
      error: `Daily limit reached for ${meter} (${DAILY_LIMITS[meter]}/day). The precinct reopens at midnight UTC.`,
    }
  }
  // create(...) with an explicit id upserts and merges, so this also seeds the row.
  const write = await tools.create('usage_meter', { userId, day, [meter]: used + 1 }, id)
  if (!write.success) {
    // Fail closed: if we can't meter, we don't spend.
    console.warn(`[quota] write failed for ${meter}: ${write.error}`)
    return { ok: false, error: 'Could not record usage. Try again in a moment.' }
  }
  return { ok: true }
}
