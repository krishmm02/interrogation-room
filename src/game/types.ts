/**
 * Game types shared by the worker (server actions) and the browser.
 *
 * The split that matters: everything in `PublicCase` is safe to send to the
 * browser. Everything in `SealedCase` (who did it, each suspect's secret) only
 * ever exists inside the worker, or inside an AES-GCM sealed token the browser
 * cannot read. See src/game/server/seal.ts.
 */

export const SETTINGS = [
  { id: 'liner', label: '1920s ocean liner', prompt: 'a luxury transatlantic ocean liner in 1926, mid-voyage at night' },
  { id: 'startup', label: 'AI startup launch party', prompt: 'a rooftop launch party for a hyped AI startup in San Francisco, present day' },
  { id: 'mars', label: 'Mars research outpost', prompt: 'a cramped six-person research outpost on Mars in 2071, during a dust storm' },
  { id: 'lodge', label: 'Snowed-in ski lodge', prompt: 'a remote alpine ski lodge cut off by a blizzard, present day' },
  { id: 'museum', label: 'Museum gala after hours', prompt: 'a black-tie fundraising gala inside a natural history museum, after closing' },
  { id: 'train', label: 'Overnight sleeper train', prompt: 'an overnight sleeper train crossing the Alps in 1958' },
] as const

export type SettingId = (typeof SETTINGS)[number]['id'] | 'random'

export type Gender = 'male' | 'female'

export interface PublicSuspect {
  id: string
  name: string
  /** Picks a fitting browser voice; not a secret (the mugshot shows it anyway). */
  gender: Gender
  age: number
  occupation: string
  relationship: string
  demeanor: string
  appearance: string
  alibi: string
}

export interface PublicCase {
  caseId: string
  title: string
  setting: string
  briefing: string
  victim: { name: string; description: string; causeOfDeath: string }
  timeOfDeath: string
  crimeScene: string
  clues: string[]
  suspects: PublicSuspect[]
  /** Stable id for the briefing line (the voice player keys lines by it). */
  briefingSig: string
}

/** Private per-suspect sheet — sealed, never sent in the clear. */
export interface PrivateSuspect {
  id: string
  gender: Gender
  secret: string
  knowledge: string
  pressurePoint: string
  isKiller: boolean
}

export interface Solution {
  killerId: string
  motive: string
  method: string
  keyEvidence: string
  explanation: string
}

export interface SealedCase {
  v: 1
  caseId: string
  userId: string
  issuedAt: number
  public: Omit<PublicCase, 'briefingSig'>
  /** Illustrator prompt for the scene; kept server-side so the image action builds its own prompts. */
  sceneVisual: string
  suspects: PrivateSuspect[]
  solution: Solution
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface InterrogationReply {
  reply: string
  stageDirection: string
  stress: number
  sig: string
}

export interface Verdict {
  correct: boolean
  accusedId: string
  score: number
  rank: string
  critique: string
  solution: Solution
}

/** Game rules that both sides agree on. The server enforces the per-suspect cap. */
export const RULES = {
  maxQuestionsPerSuspect: 8,
  maxQuestionChars: 280,
  maxReasoningChars: 800,
} as const
