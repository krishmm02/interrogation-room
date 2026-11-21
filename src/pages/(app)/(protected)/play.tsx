/**
 * /play — the game. Protected: every action spends owner credits, so a
 * signed-in DeepSpace account is required (and metered per user server-side).
 *
 * State machine: loading saved game → setup → (generating) → board ⇄ room → verdict.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '@/components/ui'
import { callAction, getVoicePref, loadGame, saveGame, setVoicePref, type GameState, type Line } from '../../../game/client'
import type { InterrogationReply, PublicCase, SettingId, Verdict } from '../../../game/types'
import { CaseSetup } from '../../../game/ui/CaseSetup'
import { CaseBoard } from '../../../game/ui/CaseBoard'
import { InterrogationRoom } from '../../../game/ui/InterrogationRoom'
import { AccuseDialog, VerdictView } from '../../../game/ui/Accusation'
import { useVoice } from '../../../game/ui/useVoice'

export default function PlayPage() {
  const { error: toastError } = useToast()
  const [hydrated, setHydrated] = useState(false)
  const [game, setGame] = useState<GameState | null>(null)
  const [generating, setGenerating] = useState(false)
  const [room, setRoom] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [accusing, setAccusing] = useState<'closed' | 'open' | 'busy'>('closed')
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set())
  const [voiceOn, setVoiceOn] = useState(true)
  const requested = useRef(new Set<string>())
  const voice = useVoice(game?.token)

  // Restore the case in progress (survives refresh; see game/client.ts).
  useEffect(() => {
    setVoiceOn(getVoicePref())
    loadGame().then((g) => {
      setGame(g)
      setHydrated(true)
    })
  }, [])

  // Persist every change, debounced so typing notes doesn't thrash IndexedDB.
  useEffect(() => {
    if (!hydrated) return
    const t = setTimeout(() => void saveGame(game), 400)
    return () => clearTimeout(t)
  }, [game, hydrated])

  const renderImage = useCallback(async (token: string, target: string) => {
    requested.current.add(`${token.slice(0, 16)}:${target}`)
    setFailedImages((s) => {
      const n = new Set(s)
      n.delete(target)
      return n
    })
    const res = await callAction<{ target: string; image: string }>('renderImage', { token, target })
    if (res.success) {
      setGame((g) => (g && g.token === token ? { ...g, images: { ...g.images, [target]: res.data.image } } : g))
    } else {
      setFailedImages((s) => new Set(s).add(target))
    }
  }, [])

  // Develop any photos the case doesn't have yet — once per target per mount.
  useEffect(() => {
    if (!game || game.verdict) return
    for (const target of ['scene', ...game.case.suspects.map((s) => s.id)]) {
      const key = `${game.token.slice(0, 16)}:${target}`
      if (!game.images[target] && !requested.current.has(key)) void renderImage(game.token, target)
    }
  }, [game, renderImage])

  const openCase = async (setting: SettingId) => {
    setGenerating(true)
    const res = await callAction<{ token: string; case: PublicCase }>('openNewCase', { setting })
    setGenerating(false)
    if (!res.success) {
      toastError('Could not open a case', res.error)
      return
    }
    setFailedImages(new Set())
    setRoom(null)
    setGame({ token: res.data.token, case: res.data.case, images: {}, transcripts: {}, stress: {}, notes: '' })
  }

  const ask = async (question: string) => {
    if (!game || !room) return
    const suspectId = room
    const prior = game.transcripts[suspectId] ?? []
    const history = prior.map(({ role, content }) => ({ role, content }))
    const optimistic: Line = { role: 'user', content: question }
    setGame((g) => g && { ...g, transcripts: { ...g.transcripts, [suspectId]: [...prior, optimistic] } })
    setAsking(true)
    const res = await callAction<InterrogationReply>('interrogate', { token: game.token, suspectId, history, question })
    setAsking(false)
    if (!res.success) {
      // Roll back so the question count stays honest with the server.
      setGame((g) => g && { ...g, transcripts: { ...g.transcripts, [suspectId]: prior } })
      toastError('No answer', res.error)
      return
    }
    const r = res.data
    const answer: Line = { role: 'assistant', content: r.reply, stage: r.stageDirection, stress: r.stress, sig: r.sig }
    setGame((g) =>
      g && {
        ...g,
        transcripts: { ...g.transcripts, [suspectId]: [...prior, optimistic, answer] },
        stress: { ...g.stress, [suspectId]: r.stress },
      },
    )
    if (voiceOn) {
      const err = await voice.play(suspectId, r.reply, r.sig)
      if (err) toastError('Voice unavailable', err)
    }
  }

  const accuse = async (suspectId: string, reasoning: string) => {
    if (!game) return
    setAccusing('busy')
    const res = await callAction<Verdict>('accuse', { token: game.token, suspectId, reasoning })
    if (!res.success) {
      setAccusing('open')
      toastError('The captain sent it back', res.error)
      return
    }
    voice.stop()
    setAccusing('closed')
    setRoom(null)
    setGame((g) => g && { ...g, verdict: res.data })
  }

  const newCase = () => {
    voice.stop()
    setGame(null)
    setRoom(null)
  }

  if (!hydrated) return <div aria-busy="true" className="min-h-full" />

  return (
    <div className="lamp grain min-h-full">
      {!game ? (
        <CaseSetup onOpen={openCase} busy={generating} />
      ) : game.verdict ? (
        <VerdictView game={game} onNewCase={newCase} />
      ) : room ? (
        <InterrogationRoom
          game={game}
          suspectId={room}
          busy={asking}
          voiceOn={voiceOn}
          onToggleVoice={() => {
            setVoiceOn((v) => {
              setVoicePref(!v)
              if (v) voice.stop()
              return !v
            })
          }}
          onAsk={ask}
          onBack={() => {
            voice.stop()
            setRoom(null)
          }}
          voice={voice}
        />
      ) : (
        <>
          <CaseBoard
            game={game}
            failedImages={failedImages}
            onRetryImage={(t) => void renderImage(game.token, t)}
            onInterrogate={setRoom}
            onAccuse={() => setAccusing('open')}
            onNotes={(notes) => setGame((g) => g && { ...g, notes })}
            voice={voice}
          />
          <div className="mx-auto max-w-7xl px-4 pb-10">
            <button type="button" onClick={newCase} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Abandon this case and open a new one
            </button>
          </div>
        </>
      )}
      {game && accusing !== 'closed' && (
        <AccuseDialog game={game} busy={accusing === 'busy'} onClose={() => setAccusing('closed')} onSubmit={accuse} />
      )}
    </div>
  )
}
