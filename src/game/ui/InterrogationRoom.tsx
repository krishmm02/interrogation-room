import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Loader2, Pause, Send, Volume2, VolumeX, FileSearch } from 'lucide-react'
import type { GameState, Line } from '../client'
import { RULES } from '../types'
import { Portrait, StressMeter } from './Portrait'
import { cn } from '@/lib/utils'

interface Props {
  game: GameState
  suspectId: string
  busy: boolean
  voiceOn: boolean
  onToggleVoice: () => void
  onAsk: (question: string) => void
  onBack: () => void
  voice: { play: (speaker: string, text: string, sig: string) => void; stop: () => void; playing: string | null; loading: string | null }
}

const OPENERS = ['Where were you at the time of death?', 'How well did you know the victim?', 'Did you see anyone else nearby?']

export function InterrogationRoom({ game, suspectId, busy, voiceOn, onToggleVoice, onAsk, onBack, voice }: Props) {
  const suspect = game.case.suspects.find((s) => s.id === suspectId)!
  const lines: Line[] = game.transcripts[suspectId] ?? []
  const asked = lines.filter((l) => l.role === 'user').length
  const left = RULES.maxQuestionsPerSuspect - asked
  const stress = game.stress[suspectId] ?? 0
  const lastStage = [...lines].reverse().find((l) => l.role === 'assistant')?.stage
  const [draft, setDraft] = useState('')
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [lines.length, busy])

  const submit = (q: string) => {
    const text = q.trim()
    if (!text || busy || left <= 0) return
    onAsk(text)
    setDraft('')
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-4 px-4 py-4 md:grid-cols-[300px_minmax(0,1fr)] md:gap-6 md:py-6" data-testid="interrogation-room">
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to the case board
        </button>
        {/* Compact row on phones so the transcript stays above the fold; tall card from md up. */}
        <div className="flex overflow-hidden rounded border border-border bg-card md:block">
          <Portrait
            src={game.images[suspectId]}
            alt={suspect.name}
            className={cn('aspect-[3/4] w-28 shrink-0 transition-[filter] duration-700 md:w-full', stress >= 75 && 'contrast-125')}
          />
          <div className="min-w-0 flex-1 space-y-3 p-4">
            <div>
              <p className="font-display text-3xl leading-none tracking-wide">{suspect.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">{suspect.age} · {suspect.occupation} · {suspect.demeanor}</p>
            </div>
            <StressMeter value={stress} />
            {lastStage && <p className="font-type text-xs italic text-muted-foreground" data-testid="stage-direction">*{lastStage}*</p>}
          </div>
        </div>
      </div>

      <div className="flex h-[calc(100vh-15rem)] min-h-[420px] flex-col overflow-hidden md:h-auto md:min-h-[70vh] rounded border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <p className="font-type text-xs uppercase tracking-[0.25em] text-muted-foreground">
            Interview room 2 · <span className={left <= 2 ? 'text-blood' : 'text-primary'}>{left} questions left</span>
          </p>
          <button
            type="button"
            onClick={onToggleVoice}
            className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-pressed={voiceOn}
          >
            {voiceOn ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4" />}
            Voice {voiceOn ? 'on' : 'off'}
          </button>
        </div>

        <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto p-4" data-testid="transcript">
          {lines.length === 0 && (
            <p className="py-10 text-center font-type text-sm text-muted-foreground">
              {suspect.name} sits across the table, waiting. The tape is rolling.
            </p>
          )}
          {lines.map((l, i) =>
            l.role === 'user' ? (
              <div key={i} className="ml-auto max-w-[85%] rounded bg-primary/15 px-3 py-2 text-sm rise">
                <p className="mb-0.5 font-type text-[10px] uppercase tracking-widest text-primary">You</p>
                {l.content}
              </div>
            ) : (
              <div key={i} className="max-w-[90%] rise" data-testid="suspect-line">
                <p className="mb-0.5 font-type text-[10px] uppercase tracking-widest text-muted-foreground">{suspect.name}</p>
                <div className="flex items-start gap-2">
                  <p className="paper rounded-sm px-3 py-2 font-type text-[15px] leading-relaxed">{l.content}</p>
                  {l.sig && (
                    <button
                      type="button"
                      onClick={() => (voice.playing === l.sig ? voice.stop() : voice.play(suspectId, l.content, l.sig!))}
                      className="mt-1 text-muted-foreground hover:text-primary"
                      aria-label="Play this line"
                    >
                      {voice.loading === l.sig ? <Loader2 className="h-4 w-4 animate-spin" /> : voice.playing === l.sig ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              </div>
            ),
          )}
          {busy && (
            <p className="font-type text-sm italic text-muted-foreground" data-testid="suspect-thinking">
              {suspect.name} considers the question<span className="caret" />
            </p>
          )}
        </div>

        <div className="space-y-2 border-t border-border p-3">
          <div className="flex flex-wrap gap-1.5">
            {lines.length === 0
              ? OPENERS.map((q) => (
                  <button key={q} type="button" disabled={busy} onClick={() => submit(q)} className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/60 hover:text-foreground disabled:opacity-50">
                    {q}
                  </button>
                ))
              : game.case.clues.map((clue, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={busy || left <= 0}
                    title={clue}
                    onClick={() => setDraft(`I want to ask about this evidence: "${clue.slice(0, 120)}". `)}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/60 hover:text-foreground disabled:opacity-50"
                  >
                    <FileSearch className="h-3 w-3" /> Present exhibit {String.fromCharCode(66 + i)}
                  </button>
                ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit(draft)
            }}
            className="flex gap-2"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, RULES.maxQuestionChars))}
              disabled={busy || left <= 0}
              placeholder={left <= 0 ? `${suspect.name} has lawyered up.` : 'Ask a question, push on a lie…'}
              data-testid="question-input"
              className="min-w-0 flex-1 rounded border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim() || left <= 0}
              data-testid="ask"
              className="inline-flex items-center gap-1.5 rounded bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
