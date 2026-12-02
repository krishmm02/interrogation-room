import { describe, expect, it } from 'vitest'
import { openCase, sealCase, signSpeech, verifySpeech, CASE_TTL_MS } from './seal'
import { __test } from './actions'
import type { SealedCase } from '../types'

const KEY = 'test-secret-that-is-long-enough-0123456789abcdef'

function fixture(overrides: Partial<SealedCase> = {}): SealedCase {
  return {
    v: 1,
    caseId: 'case-1',
    userId: 'user-a',
    issuedAt: Date.now(),
    public: {
      caseId: 'case-1', title: 'T', setting: 'S', briefing: 'B',
      victim: { name: 'V', description: 'd', causeOfDeath: 'c' },
      timeOfDeath: 'midnight', crimeScene: 'scene', clues: ['a', 'b'], suspects: [],
    },
    sceneVisual: 'room',
    suspects: [],
    solution: { killerId: 's2', motive: 'm', method: 'x', keyEvidence: 'k', explanation: 'e' },
    ...overrides,
  }
}

describe('case sealing', () => {
  it('round-trips for the owning user and hides the solution', async () => {
    const token = await sealCase(KEY, fixture())
    // Long markers: a 2-char id like 's2' can appear in ciphertext by chance.
    expect(token).not.toContain('killerId')
    expect(token).not.toContain('explanation')
    expect(token).not.toContain(btoa('"killerId"').slice(0, 8))
    const opened = await openCase(KEY, token, 'user-a')
    expect(opened.ok && opened.data.solution.killerId).toBe('s2')
  })

  it('refuses another user, a tampered token, a wrong key, and an expired case', async () => {
    const token = await sealCase(KEY, fixture())
    expect((await openCase(KEY, token, 'user-b')).ok).toBe(false)

    const flipped = token.slice(0, 30) + (token[30] === 'A' ? 'B' : 'A') + token.slice(31)
    expect((await openCase(KEY, flipped, 'user-a')).ok).toBe(false)

    expect((await openCase(`${KEY}-other`, token, 'user-a')).ok).toBe(false)

    const old = await sealCase(KEY, fixture({ issuedAt: Date.now() - CASE_TTL_MS - 1 }))
    expect((await openCase(KEY, old, 'user-a')).ok).toBe(false)

    expect((await openCase(KEY, 42, 'user-a')).ok).toBe(false)
  })

  it('fails closed without a configured secret', async () => {
    await expect(sealCase(undefined, fixture())).rejects.toThrow(/CASE_SEAL_KEY/)
  })
})

describe('speech signatures', () => {
  it('only verifies the exact case, speaker, and text that were signed', async () => {
    const sig = await signSpeech(KEY, 'case-1', 's1', 'I was in the library.')
    expect(await verifySpeech(KEY, 'case-1', 's1', 'I was in the library.', sig)).toBe(true)
    expect(await verifySpeech(KEY, 'case-1', 's1', 'I did it.', sig)).toBe(false)
    expect(await verifySpeech(KEY, 'case-1', 's2', 'I was in the library.', sig)).toBe(false)
    expect(await verifySpeech(KEY, 'case-2', 's1', 'I was in the library.', sig)).toBe(false)
    expect(await verifySpeech(KEY, 'case-1', 's1', 'I was in the library.', 'garbage')).toBe(false)
  })
})

describe('normalizeCase', () => {
  const suspect = (id: string, isKiller: boolean, gender = 'male') => ({
    id, name: `N${id}`, age: 40, gender, occupation: 'o', relationship: 'r', demeanor: 'd',
    appearance: 'a', alibi: 'al', secret: 's', knowledge: 'k', pressurePoint: 'p', isKiller,
  })
  const raw = (suspects: ReturnType<typeof suspect>[], killerId = 's2') => ({
    title: 'Case', briefing: 'b', timeOfDeath: 't', crimeScene: 'c', sceneVisual: 'v',
    victim: { name: 'V', description: 'd', causeOfDeath: 'x' },
    clues: ['1', '2', '3', '4'],
    suspects,
    solution: { killerId, motive: 'm', method: 'me', keyEvidence: 'k', explanation: 'e' },
  })

  it('accepts a well-formed case and exposes gender for voices', () => {
    const n = __test.normalizeCase(raw([suspect('s1', false), suspect('s2', true), suspect('s3', false, 'female')]))
    expect(n.solution.killerId).toBe('s2')
    expect(n.pub.suspects.map((s) => s.id)).toEqual(['s1', 's2', 's3'])
    expect(n.pub.suspects.map((s) => s.gender)).toEqual(['male', 'male', 'female'])
    // Private fields never leak into the public suspect objects.
    expect(JSON.stringify(n.pub)).not.toContain('pressurePoint')
  })

  it('rejects zero or multiple killers and incomplete casts', () => {
    expect(() => __test.normalizeCase(raw([suspect('s1', false), suspect('s2', false), suspect('s3', false)], 'nobody'))).toThrow()
    expect(() => __test.normalizeCase(raw([suspect('s1', true), suspect('s2', true), suspect('s3', false)]))).toThrow()
    expect(() => __test.normalizeCase(raw([suspect('s1', false), suspect('s2', true)]))).toThrow()
  })

  it('remaps model ids so the killer survives non-standard ids', () => {
    const n = __test.normalizeCase(raw([suspect('a', false), suspect('b', false), suspect('c', false)], 'c'))
    expect(n.solution.killerId).toBe('s3')
  })
})

describe('sanitizeHistory', () => {
  it('rejects bad roles and non-strings, truncates long content', () => {
    expect(__test.sanitizeHistory([{ role: 'system', content: 'x' }])).toBeNull()
    expect(__test.sanitizeHistory([{ role: 'user', content: 5 }])).toBeNull()
    expect(__test.sanitizeHistory('nope')).toBeNull()
    const long = __test.sanitizeHistory([{ role: 'user', content: 'x'.repeat(5000) }])
    expect(long?.[0].content.length).toBe(700)
  })
})
