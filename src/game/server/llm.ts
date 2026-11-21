/**
 * Thin helpers over the DeepSpace integration proxy (`tools.integration`).
 * No provider API keys live in this app — the platform proxy holds them and
 * bills the app owner's credits (see src/integrations.ts).
 */

import type { ActionTools } from 'deepspace/worker'
import type { ChatTurn } from '../types'

/** Case authoring needs coherence; interrogation needs speed. */
export const MODELS = {
  author: 'claude-sonnet-5-5',
  actor: 'claude-haiku-5-5',
} as const

export class GameError extends Error {}

/** Anthropic Messages-style responses, tolerant of the proxy's envelope. */
function extractText(data: unknown): string {
  const d = data as Record<string, unknown> | null
  if (!d) return ''
  if (Array.isArray(d.content)) {
    return (d.content as Array<{ type?: string; text?: string }>)
      .filter((b) => b.type === 'text' || typeof b.text === 'string')
      .map((b) => b.text ?? '')
      .join('')
  }
  if (typeof d.text === 'string') return d.text
  if (typeof d.content === 'string') return d.content
  const choice = (d.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]
  if (choice?.message?.content) return choice.message.content
  if (d.data) return extractText(d.data)
  return ''
}

export async function claude(
  tools: ActionTools,
  opts: { model: string; system: string; messages: ChatTurn[]; maxTokens: number; temperature?: number },
): Promise<string> {
  const res = await tools.integration('anthropic/chat-completion', {
    model: opts.model,
    system: opts.system,
    messages: opts.messages,
    max_tokens: opts.maxTokens,
    // Sonnet 5.5 thinks by default; on a 4k budget that consumed ~3.6k tokens
    // and truncated the case JSON. These are structured-output calls where
    // latency matters more than deliberation, so turn it off. (Not in the
    // proxy's published schema, but verified to pass through.)
    thinking: { type: 'disabled' },
    ...(opts.temperature === undefined ? {} : { temperature: opts.temperature }),
  })
  if (!res.success) {
    console.warn(`[claude] ${opts.model} failed: ${res.error}`)
    throw new GameError(
      res.code === 'insufficient_credits'
        ? 'The precinct is out of funding (owner credits exhausted).'
        : 'The witness went quiet — the AI call failed. Try again.',
    )
  }
  const text = extractText(res.data)
  if (!text) throw new GameError('The AI returned an empty response. Try again.')
  return text
}

/** Pull the first JSON object out of a model reply (tolerates ```json fences). */
export function parseJsonObject<T>(text: string): T {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) throw new GameError('The AI response was not valid JSON.')
  try {
    return JSON.parse(text.slice(start, end + 1)) as T
  } catch {
    throw new GameError('The AI response was not valid JSON.')
  }
}

export function clampStr(v: unknown, max: number, fallback = ''): string {
  const s = typeof v === 'string' ? v.trim() : fallback
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}
