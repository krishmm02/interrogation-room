/**
 * Claude calls, made directly with the Anthropic SDK. The key comes from the
 * ANTHROPIC_API_KEY environment variable (set it in the Vercel project).
 */

import Anthropic from '@anthropic-ai/sdk'
import type { ChatTurn } from '../types.js'

/** Case authoring needs coherence; interrogation needs speed. */
export const MODELS = {
  author: 'claude-sonnet-5-5',
  actor: 'claude-haiku-5-5',
} as const

export class GameError extends Error {}

let client: Anthropic | null = null
function anthropic(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not set.')
  client ??= new Anthropic()
  return client
}

/**
 * Thinking is turned off: these are short structured-output calls where
 * latency matters more than deliberation (with thinking on, Sonnet spent most
 * of a 4k budget thinking and truncated the case JSON). Sonnet 5.5 rejects
 * `disabled` and takes `between_tools` instead; Haiku 5.5 accepts `disabled`
 * at its default effort. Neither model accepts a non-default temperature.
 */
function thinkingOff(model: string) {
  return model.startsWith('claude-sonnet-5-5') ? { type: 'between_tools' } : { type: 'disabled' }
}

export async function claude(opts: {
  model: string
  system: string
  messages: ChatTurn[]
  maxTokens: number
}): Promise<string> {
  let response: Anthropic.Message
  try {
    response = await anthropic().messages.create({
      model: opts.model,
      max_tokens: opts.maxTokens,
      system: opts.system,
      messages: opts.messages,
      // `between_tools` is newer than some SDK type definitions.
      thinking: thinkingOff(opts.model) as unknown as Anthropic.ThinkingConfigParam,
    })
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      throw new GameError('The precinct is swamped. Try again in a minute.')
    }
    if (err instanceof Anthropic.APIError) {
      console.warn(`[claude] ${opts.model} failed: ${err.status} ${err.message}`)
      throw new GameError('The witness went quiet — the AI call failed. Try again.')
    }
    throw err
  }
  if (response.stop_reason === 'refusal') {
    throw new GameError('The witness refused to talk. Try a different question.')
  }
  const text = response.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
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
