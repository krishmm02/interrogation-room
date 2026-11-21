import { useCallback, useEffect, useRef, useState } from 'react'
import { callAction } from '../client'

/**
 * Plays server-signed lines through ElevenLabs. Audio is cached per signature
 * so replaying a line never bills twice, and only one line plays at a time.
 */
export function useVoice(token: string | undefined) {
  const cache = useRef(new Map<string, string>())
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [loading, setLoading] = useState<string | null>(null)

  useEffect(() => () => audio.current?.pause(), [])

  const stop = useCallback(() => {
    audio.current?.pause()
    setPlaying(null)
  }, [])

  const play = useCallback(
    async (speaker: string, text: string, sig: string): Promise<string | null> => {
      if (!token) return null
      audio.current?.pause()
      setPlaying(null)
      let url = cache.current.get(sig)
      if (!url) {
        setLoading(sig)
        const res = await callAction<{ audioUrl: string }>('speak', { token, speaker, text, sig })
        setLoading(null)
        if (!res.success) return res.error
        url = res.data.audioUrl
        cache.current.set(sig, url)
      }
      const el = new Audio(url)
      audio.current = el
      el.onended = () => setPlaying((p) => (p === sig ? null : p))
      setPlaying(sig)
      try {
        await el.play()
      } catch {
        // Autoplay blocked until the user interacts; the replay button still works.
        setPlaying(null)
      }
      return null
    },
    [token],
  )

  return { play, stop, playing, loading }
}
