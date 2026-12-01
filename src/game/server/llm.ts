/**
 * Text generation with Google Gemini (free tier works). The key comes from the
 * GEMINI_API_KEY secret. Models default to Google's "latest" aliases so the
 * game keeps working as Google retires model versions; override with the
 * GEMINI_CASE_MODEL / GEMINI_SUSPECT_MODEL variables.
 */

import type { ChatTurn } from '../types.js'

/** Case authoring needs coherence; interrogation needs speed. */
export const MODELS = {
  get author() {
    return process.env.GEMINI_CASE_MODEL || 'gemini-flash-latest'
  },
  get actor() {
    return process.env.GEMINI_SUSPECT_MODEL || 'gemini-flash-lite-latest'
  },
}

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
export async function llm(opts: {
  model: string
  system: string
  messages: ChatTurn[]
  maxTokens: number
}): Promise<string> {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('GEMINI_API_KEY is not set.')

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(opts.model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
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
      }),
    },
  )

  if (res.status === 429) {
    throw new GameError('The precinct hit its free daily limit with Google. Try again later.')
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
