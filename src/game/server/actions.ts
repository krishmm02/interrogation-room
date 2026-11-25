/**
 * Server actions — the game's entire backend.
 *
 * Every paid integration call (Claude, Gemini, ElevenLabs) happens here, never
 * in the browser: the browser only sends game intents ("ask s2 this
 * question"), and the server builds the actual prompts. That means a player
 * can't use your API keys as a general-purpose LLM / image / TTS proxy.
 *
 * Each action: open the sealed case token → meter spend (per IP) → call the
 * provider → validate/clamp the model output → return only public data.
 * Served by api/actions/[name].ts.
 */

import {
  RULES,
  SETTINGS,
  type ChatTurn,
  type Gender,
  type InterrogationReply,
  type PrivateSuspect,
  type PublicCase,
  type PublicSuspect,
  type SealedCase,
  type Verdict,
} from '../types.js'
import { claude, clampStr, GameError, MODELS, parseJsonObject } from './llm.js'
import { generateImage, generateSpeech } from './media.js'
import {
  CASE_AUTHOR_SYSTEM,
  caseAuthorUserPrompt,
  JUDGE_SYSTEM,
  judgeUserPrompt,
  portraitPrompt,
  scenePrompt,
  suspectSystemPrompt,
} from './prompts.js'
import { openCase as openSealed, sealCase, signSpeech, verifySpeech } from './seal.js'
import { spend } from './quota.js'

export type ActionResult<T> = { success: true; data: T } | { success: false; error: string }
type ActionHandler = (ctx: { ip: string; params: Record<string, unknown> }) => Promise<ActionResult<unknown>>

/**
 * There are no accounts, so every token is sealed to the same holder id.
 * Spend limits are per IP (quota.ts), so binding a token to a person no
 * longer protects anything.
 */
const PLAYER = 'player'

function sealKey(): string | undefined {
  return process.env.CASE_SEAL_KEY
}
const openCase = (token: unknown) => openSealed(sealKey(), token, PLAYER)

const NARRATOR = 'narrator'
const NARRATOR_VOICE = 'JBFqnCBsd6RMkjVDRZzb' // George — gravelly, British

/** ElevenLabs premade voices, split so each suspect gets a distinct, fitting voice. */
const VOICES: Record<Gender, string[]> = {
  male: ['nPczCjzI2devNBz1zQrb', 'N2lVS1w4EtoT3dr4eOWO', 'onwK4e9ZLuTAKqWW03F9', 'pNInz6obpgDQGcFmaJgB', 'IKne3meq5aSn9XLyUdCD'],
  female: ['21m00Tcm4TlvDq8ikWAM', 'EXAVITQu4vr4xnJritjQ', 'XrExE9yKIg1WjnnlVkGX', 'pFZP5JQG7iQjIQuC4Bku', 'XB0fDUnXU5powFXDhCwa'],
}

const fail = (error: string): ActionResult<never> => ({ success: false, error })

/** Runs an action body and converts GameErrors / missing config into a clean error result. */
async function guarded<T>(name: string, fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn()
  } catch (err) {
    if (err instanceof GameError) return fail(err.message)
    console.error(`[action:${name}] ${err instanceof Error ? err.message : String(err)}`)
    return fail('Something went wrong at the precinct. Try again.')
  }
}

function shuffle<T>(arr: readonly T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ─── Case generation ────────────────────────────────────────────────────────

interface RawSuspect {
  id?: unknown; name?: unknown; age?: unknown; gender?: unknown; occupation?: unknown
  relationship?: unknown; demeanor?: unknown; appearance?: unknown; alibi?: unknown
  secret?: unknown; knowledge?: unknown; pressurePoint?: unknown; isKiller?: unknown
}
interface RawCase {
  title?: unknown; briefing?: unknown; timeOfDeath?: unknown; crimeScene?: unknown; sceneVisual?: unknown
  victim?: { name?: unknown; description?: unknown; causeOfDeath?: unknown }
  clues?: unknown; suspects?: RawSuspect[]
  solution?: { killerId?: unknown; motive?: unknown; method?: unknown; keyEvidence?: unknown; explanation?: unknown }
}

/** The model's JSON is untrusted: normalize it into a well-formed case or refuse. */
function normalizeCase(raw: RawCase): Omit<SealedCase, 'v' | 'caseId' | 'userId' | 'issuedAt' | 'public'> & {
  pub: Omit<PublicCase, 'caseId' | 'briefingSig' | 'setting'>
} {
  const suspectsRaw = Array.isArray(raw.suspects) ? raw.suspects.slice(0, 3) : []
  if (suspectsRaw.length !== 3) throw new GameError('The case file came back incomplete. Try again.')

  const killerId = String(raw.solution?.killerId ?? '')
  const ids = ['s1', 's2', 's3']
  const voicePools = { male: shuffle(VOICES.male), female: shuffle(VOICES.female) }

  const pubSuspects: PublicSuspect[] = []
  const privSuspects: PrivateSuspect[] = []
  suspectsRaw.forEach((s, i) => {
    const id = ids[i]
    const originalId = String(s.id ?? id)
    const gender: Gender = s.gender === 'female' ? 'female' : 'male'
    pubSuspects.push({
      id,
      name: clampStr(s.name, 60, `Suspect ${i + 1}`),
      age: Math.max(18, Math.min(95, Math.round(Number(s.age) || 40))),
      occupation: clampStr(s.occupation, 80),
      relationship: clampStr(s.relationship, 240),
      demeanor: clampStr(s.demeanor, 80),
      appearance: clampStr(s.appearance, 400),
      alibi: clampStr(s.alibi, 300),
    })
    privSuspects.push({
      id,
      gender,
      voiceId: voicePools[gender].pop() ?? NARRATOR_VOICE,
      secret: clampStr(s.secret, 600),
      knowledge: clampStr(s.knowledge, 500),
      pressurePoint: clampStr(s.pressurePoint, 400),
      // Model ids are remapped to s1..s3; match the killer on either form.
      isKiller: originalId === killerId || s.isKiller === true,
    })
  })

  // Exactly one killer, and the solution must agree with the sheets.
  const killers = privSuspects.filter((s) => s.isKiller)
  if (killers.length !== 1) throw new GameError('The case file contradicted itself. Try again.')

  const clues = (Array.isArray(raw.clues) ? raw.clues : []).slice(0, 5).map((c) => clampStr(c, 200)).filter(Boolean)
  if (clues.length < 2) throw new GameError('The case file came back incomplete. Try again.')

  return {
    pub: {
      title: clampStr(raw.title, 80, 'An Unnamed Case'),
      briefing: clampStr(raw.briefing, 600),
      victim: {
        name: clampStr(raw.victim?.name, 60, 'The Victim'),
        description: clampStr(raw.victim?.description, 240),
        causeOfDeath: clampStr(raw.victim?.causeOfDeath, 160),
      },
      timeOfDeath: clampStr(raw.timeOfDeath, 100),
      crimeScene: clampStr(raw.crimeScene, 500),
      clues,
      suspects: pubSuspects,
    },
    sceneVisual: clampStr(raw.sceneVisual, 400, 'an empty, disturbed room at night'),
    suspects: privSuspects,
    solution: {
      killerId: killers[0].id,
      motive: clampStr(raw.solution?.motive, 400),
      method: clampStr(raw.solution?.method, 400),
      keyEvidence: clampStr(raw.solution?.keyEvidence, 400),
      explanation: clampStr(raw.solution?.explanation, 900),
    },
  }
}

const openNewCase: ActionHandler = ({ ip, params }) =>
  guarded('openNewCase', async () => {
    const requested = String(params.setting ?? 'random')
    // Only preset settings — free text would be a prompt-injection surface.
    const setting =
      SETTINGS.find((s) => s.id === requested) ?? SETTINGS[Math.floor(Math.random() * SETTINGS.length)]

    const quota = await spend(ip, 'cases')
    if (!quota.ok) return fail(quota.error)

    const seed = crypto.randomUUID().slice(0, 8)
    const text = await claude({
      model: MODELS.author,
      system: CASE_AUTHOR_SYSTEM,
      messages: [{ role: 'user', content: caseAuthorUserPrompt(setting.prompt, seed) }],
      // Headroom in case extended thinking is ever re-enabled upstream (it
      // used ~3.6k tokens in testing and truncated the JSON at 4000).
      maxTokens: 8000,
    })
    const n = normalizeCase(parseJsonObject<RawCase>(text))

    const caseId = crypto.randomUUID()
    const publicPart: Omit<PublicCase, 'briefingSig'> = { caseId, setting: setting.label, ...n.pub }
    const sealed: SealedCase = {
      v: 1,
      caseId,
      userId: PLAYER,
      issuedAt: Date.now(),
      public: publicPart,
      sceneVisual: n.sceneVisual,
      suspects: n.suspects,
      solution: n.solution,
    }
    const token = await sealCase(sealKey(), sealed)
    const briefingSig = await signSpeech(sealKey(), caseId, NARRATOR, publicPart.briefing)
    const publicCase: PublicCase = { ...publicPart, briefingSig }
    return { success: true, data: { token, case: publicCase } }
  })

// ─── Images (Gemini) ────────────────────────────────────────────────────────

const renderImage: ActionHandler = ({ ip, params }) =>
  guarded('renderImage', async () => {
    const opened = await openCase(params.token)
    if (!opened.ok) return fail(opened.error)
    const sealed = opened.data
    const target = String(params.target ?? '')

    // Prompts are built server-side from the sealed case — the client only picks a target.
    let prompt: string
    let aspectRatio: string
    if (target === 'scene') {
      prompt = scenePrompt(sealed.public.setting, sealed.sceneVisual)
      aspectRatio = '16:9'
    } else {
      const suspect = sealed.public.suspects.find((s) => s.id === target)
      if (!suspect) return fail('Unknown image target.')
      prompt = portraitPrompt(sealed.public.setting, suspect)
      aspectRatio = '3:4'
    }

    const quota = await spend(ip, 'images')
    if (!quota.ok) return fail(quota.error)

    const image = await generateImage(prompt, aspectRatio)
    if (!image) return fail('The photographer came back empty-handed.')
    return { success: true, data: { target, image } }
  })

// ─── Interrogation (Claude as suspect) ──────────────────────────────────────

function sanitizeHistory(raw: unknown): ChatTurn[] | null {
  if (!Array.isArray(raw)) return null
  const out: ChatTurn[] = []
  for (const t of raw) {
    const role = (t as ChatTurn)?.role
    const content = (t as ChatTurn)?.content
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null
    out.push({ role, content: content.slice(0, 700) })
  }
  return out
}

const interrogate: ActionHandler = ({ ip, params }) =>
  guarded('interrogate', async () => {
    const opened = await openCase(params.token)
    if (!opened.ok) return fail(opened.error)
    const sealed = opened.data

    const suspectId = String(params.suspectId ?? '')
    const me = sealed.public.suspects.find((s) => s.id === suspectId)
    const sheet = sealed.suspects.find((s) => s.id === suspectId)
    if (!me || !sheet) return fail('No such suspect.')

    const question = typeof params.question === 'string' ? params.question.trim() : ''
    if (!question) return fail('Ask them something, detective.')
    if (question.length > RULES.maxQuestionChars) return fail('Keep your questions short, detective.')

    const history = sanitizeHistory(params.history ?? [])
    if (!history) return fail('Interrogation transcript is malformed.')
    const asked = history.filter((t) => t.role === 'user').length
    if (asked >= RULES.maxQuestionsPerSuspect) {
      return fail(`${me.name} has lawyered up. No more questions.`)
    }

    const quota = await spend(ip, 'questions')
    if (!quota.ok) return fail(quota.error)

    // The model sees prior suspect turns as plain dialogue (what it "said").
    const messages: ChatTurn[] = [...history, { role: 'user', content: question }]
    const text = await claude({
      model: MODELS.actor,
      system: suspectSystemPrompt(sealed, me, sheet),
      messages,
      maxTokens: 400,
    })

    let parsed: { reply?: unknown; stageDirection?: unknown; stress?: unknown }
    try {
      parsed = parseJsonObject(text)
    } catch {
      // Haiku occasionally answers in plain prose; that's still a usable line.
      parsed = { reply: text, stageDirection: '', stress: 50 }
    }
    const reply = clampStr(parsed.reply, 700, '…')
    const stress = Math.max(0, Math.min(100, Math.round(Number(parsed.stress) || 0)))
    const sig = await signSpeech(sealKey(), sealed.caseId, suspectId, reply)

    const data: InterrogationReply = {
      reply,
      stageDirection: clampStr(parsed.stageDirection, 80),
      stress,
      sig,
    }
    return { success: true, data }
  })

// ─── Voice (ElevenLabs) ─────────────────────────────────────────────────────

const speak: ActionHandler = ({ ip, params }) =>
  guarded('speak', async () => {
    const opened = await openCase(params.token)
    if (!opened.ok) return fail(opened.error)
    const sealed = opened.data

    const speaker = String(params.speaker ?? '')
    const text = typeof params.text === 'string' ? params.text : ''
    // Only lines this server produced (signed) can be voiced — not arbitrary text.
    if (!(await verifySpeech(sealKey(), sealed.caseId, speaker, text, params.sig))) {
      return fail('That line was never spoken in this case.')
    }
    const voiceId =
      speaker === NARRATOR ? NARRATOR_VOICE : sealed.suspects.find((s) => s.id === speaker)?.voiceId
    if (!voiceId) return fail('No such speaker.')

    const quota = await spend(ip, 'speech')
    if (!quota.ok) return fail(quota.error)

    const audioUrl = await generateSpeech(
      text,
      voiceId,
      speaker === NARRATOR
        ? { stability: 0.6, similarity_boost: 0.8, style: 0.3 }
        : { stability: 0.4, similarity_boost: 0.75, style: 0.45 },
    )
    if (!audioUrl) return fail('The tape recorder jammed.')
    return { success: true, data: { audioUrl } }
  })

// ─── Accusation ─────────────────────────────────────────────────────────────

function rankFor(score: number, correct: boolean): string {
  if (!correct) return score >= 25 ? 'Back to Traffic Duty' : 'Badge Revoked'
  if (score >= 90) return 'Legend of the Precinct'
  if (score >= 75) return 'Chief Inspector'
  if (score >= 55) return 'Seasoned Gumshoe'
  return 'Lucky Rookie'
}

const accuse: ActionHandler = ({ ip, params }) =>
  guarded('accuse', async () => {
    const opened = await openCase(params.token)
    if (!opened.ok) return fail(opened.error)
    const sealed = opened.data

    const accusedId = String(params.suspectId ?? '')
    const accused = sealed.public.suspects.find((s) => s.id === accusedId)
    if (!accused) return fail('Accuse one of the suspects, detective.')
    const reasoning = typeof params.reasoning === 'string' ? params.reasoning.trim().slice(0, RULES.maxReasoningChars) : ''

    const quota = await spend(ip, 'verdicts')
    if (!quota.ok) return fail(quota.error)

    // Right/wrong is decided deterministically here — the LLM only grades the reasoning.
    const correct = accusedId === sealed.solution.killerId
    let score = correct ? 50 : 10
    let critique = correct ? 'You got your man. Next time, show your work.' : 'Wrong suspect. The real killer walks.'
    try {
      const text = await claude({
        model: MODELS.actor,
        system: JUDGE_SYSTEM,
        messages: [{ role: 'user', content: judgeUserPrompt(sealed, accused.name, reasoning || '(no reasoning given)') }],
        maxTokens: 300,
      })
      const j = parseJsonObject<{ score?: unknown; critique?: unknown }>(text)
      score = Math.max(0, Math.min(100, Math.round(Number(j.score) || score)))
      if (!correct) score = Math.min(score, 35)
      critique = clampStr(j.critique, 500, critique)
    } catch (err) {
      // The verdict still stands without the captain's commentary.
      console.warn(`[accuse] judge failed: ${err instanceof Error ? err.message : String(err)}`)
    }

    const data: Verdict = { correct, accusedId, score, rank: rankFor(score, correct), critique, solution: sealed.solution }
    return { success: true, data }
  })

export const actions: Record<string, ActionHandler> = {
  openNewCase,
  renderImage,
  interrogate,
  speak,
  accuse,
}

// Exported for unit tests.
export const __test = { normalizeCase, sanitizeHistory, rankFor }
