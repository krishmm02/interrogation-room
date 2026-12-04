/**
 * Text generation with Google Gemini (free tier works). The key comes from the
 * GEMINI_API_KEY secret. Models default to Google's "latest" aliases so the
 * game keeps working as Google retires model versions; override with the
 * GEMINI_CASE_MODEL / GEMINI_SUSPECT_MODEL variables.
 */

import type { ChatTurn } from '../types.js'

/**
 * Both default to Flash-Lite: on the free tier the full Flash models are often
 * overloaded (503s, or a minute-plus per reply), while Lite answers in seconds.
 * Set GEMINI_CASE_MODEL=gemini-flash-latest for richer cases if it's reliable.
 */
export const MODELS = {
  get author() {
    return process.env.GEMINI_CASE_MODEL || 'gemini-flash-lite-latest'
  },
  get actor() {
    return process.env.GEMINI_SUSPECT_MODEL || 'gemini-flash-lite-latest'
  },
}

/** Tried in order when the main models are busy. Override with GEMINI_FALLBACK_MODELS (comma-separated). */
const FALLBACK_MODELS = () =>
  (process.env.GEMINI_FALLBACK_MODELS || 'gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-3.1-flash-lite-preview')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean)

export class GameError extends Error {}

/** It's murder-mystery fiction: only block content Google rates as high risk. */
const SAFETY = [
  'HARM_CATEGORY_HARASSMENT',
  'HARM_CATEGORY_HATE_SPEECH',
  'HARM_CATEGORY_SEXUALLY_EXPLICIT',
  'HARM_CATEGORY_DANGEROUS_CONTENT',
].map((category) => ({ category, threshold: 'BLOCK_ONLY_HIGH' }))

interface GeminiResponse {
  candidates?: Array<{
    finishReason?: string
    content?: { parts?: Array<{ text?: string; thought?: boolean }> }
  }>
  promptFeedback?: { blockReason?: string }
}

/**
 * One Gemini call that must return JSON. `maxTokens` is the reply budget;
 * thinking tokens count against Gemini's output limit, so extra headroom is
 * added on top.
 */
type LlmOpts = { model: string; system: string; messages: ChatTurn[]; maxTokens: number }

export async function llm(opts: LlmOpts): Promise<string> {
  // Flash-Lite occasionally emits malformed JSON (a dropped quote, ~1 in 6
  // cases); a second attempt almost always parses.
  const text = await llmOnce(opts)
  try {
    parseJsonObject(text)
    return text
  } catch {
    console.warn(`[gemini] ${opts.model} returned invalid JSON; retrying`)
    return llmOnce(opts)
  }
}

async function llmOnce(opts: LlmOpts): Promise<string> {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('GEMINI_API_KEY is not set.')

  const request = JSON.stringify({
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: opts.messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    safetySettings: SAFETY,
    generationConfig: {
      responseMimeType: 'application/json',
      maxOutputTokens: opts.maxTokens + 8000,
    },
  })
  const overloaded = (r: Response) => r.status === 503 || r.status === 500
  const call = (model: string) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: request,
      signal: AbortSignal.timeout(90_000),
    }).catch((err: unknown) => {
      // Timeout or network failure: report it like an overloaded model.
      console.warn(`[gemini] ${model} ${err instanceof Error ? err.message : String(err)}`)
      return new Response(null, { status: 503 })
    })

  // Free-tier models are often briefly overloaded (503) or rate-limited (429),
  // and each model has its own capacity. So try the requested model, then a
  // chain of other Lite models, until one answers.
  const chain = [...new Set([opts.model, MODELS.actor, ...FALLBACK_MODELS()])]
  const busy = (r: Response) => overloaded(r) || r.status === 429
  let res = await call(chain[0])
  for (const model of chain.slice(1)) {
    if (!busy(res)) break
    console.warn(`[gemini] busy (${res.status}); trying ${model}`)
    res = await call(model)
  }

  if (res.status === 429) {
    throw new GameError('The precinct hit its free daily limit with Google. Try again later.')
  }
  if (overloaded(res)) {
    throw new GameError("Google's free AI is busy right now. Try again in a minute.")
  }
  if (!res.ok) {
    console.warn(`[gemini] ${opts.model} ${res.status} ${(await res.text()).slice(0, 300)}`)
    throw new GameError('The witness went quiet — the AI call failed. Try again.')
  }

  const body = (await res.json()) as GeminiResponse
  const candidate = body.candidates?.[0]
  if (body.promptFeedback?.blockReason || candidate?.finishReason === 'SAFETY') {
    throw new GameError('The witness refused to talk. Try a different question.')
  }
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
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
