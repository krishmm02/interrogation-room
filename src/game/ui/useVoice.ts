import { useCallback, useEffect, useRef, useState } from 'react'
import type { Gender, PublicCase } from '../types'

/**
 * Reads lines aloud with the browser's built-in speech synthesis — free, no
 * API. Each suspect gets their own voice (matched to gender where the browser
 * labels its voices) and pitch; the narrator reads low and slow. Only one line
 * plays at a time. Lines are keyed by their signature, as before.
 */

const FEMALE = /female|woman|zira|samantha|victoria|karen|moira|tessa|susan|hazel|libby|sonia|aria|jenny|fiona|serena/i
const MALE = /\bmale\b|\bman\b|david|daniel|alex|fred|george|ryan|guy|mark|james|thomas|oliver|arthur|rishi/i

function englishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return []
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'))
}

function pickVoice(voices: SpeechSynthesisVoice[], gender: Gender | null, index: number) {
  if (!voices.length) return null
  const matching = gender
    ? voices.filter((v) => (gender === 'female' ? FEMALE.test(v.name) : MALE.test(v.name) && !FEMALE.test(v.name)))
    : []
  const pool = matching.length ? matching : voices
  return pool[index % pool.length]
}

export function useVoice(caseFile: PublicCase | undefined) {
  const [playing, setPlaying] = useState<string | null>(null)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const current = useRef<SpeechSynthesisUtterance | null>(null)
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window

  // Browsers load their voice list asynchronously.
  useEffect(() => {
    if (!supported) return
    const load = () => setVoices(englishVoices())
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load)
      window.speechSynthesis.cancel()
    }
  }, [supported])

  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel()
    current.current = null
    setPlaying(null)
  }, [supported])

  const play = useCallback(
    async (speaker: string, text: string, sig: string): Promise<string | null> => {
      if (!supported) return 'This browser cannot read lines aloud.'
      window.speechSynthesis.cancel()

      const u = new SpeechSynthesisUtterance(text)
      if (speaker === 'narrator') {
        u.voice = pickVoice(voices, 'male', 0)
        u.pitch = 0.7
        u.rate = 0.92
      } else {
        const index = Math.max(0, caseFile?.suspects.findIndex((s) => s.id === speaker) ?? 0)
        const gender = caseFile?.suspects[index]?.gender ?? null
        u.voice = pickVoice(voices, gender, index + 1)
        u.pitch = [0.85, 1.05, 1.2][index % 3]
        u.rate = 1
      }
      u.onend = () => {
        if (current.current === u) {
          current.current = null
          setPlaying(null)
        }
      }
      u.onerror = u.onend
      current.current = u
      setPlaying(sig)
      window.speechSynthesis.speak(u)
      return null
    },
    [supported, voices, caseFile],
  )

  return { play, stop, playing, loading: null as string | null }
}
