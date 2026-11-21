import { Gavel, Pause, Play, Loader2 } from 'lucide-react'
import type { GameState } from '../client'
import { RULES } from '../types'
import { Portrait, StressMeter } from './Portrait'

interface Props {
  game: GameState
  failedImages: Set<string>
  onRetryImage: (target: string) => void
  onInterrogate: (suspectId: string) => void
  onAccuse: () => void
  onNotes: (notes: string) => void
  voice: { play: (speaker: string, text: string, sig: string) => void; stop: () => void; playing: string | null; loading: string | null }
}

export function CaseBoard({ game, failedImages, onRetryImage, onInterrogate, onAccuse, onNotes, voice }: Props) {
  const c = game.case
  const narrating = voice.playing === c.briefingSig
  const narrLoading = voice.loading === c.briefingSig

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_340px]" data-testid="case-board">
      <div className="min-w-0 space-y-6">
        {/* Case header + scene photo */}
        <section className="overflow-hidden rounded border border-border bg-card rise">
          <Portrait
            src={game.images.scene}
            alt="Crime scene"
            failed={failedImages.has('scene')}
            onRetry={() => onRetryImage('scene')}
            className="aspect-[16/9] max-h-[360px] w-full"
            label="Exhibit A · the scene"
          />
          <div className="p-5">
            <p className="font-type text-xs uppercase tracking-[0.25em] text-primary">{c.setting}</p>
            <h1 className="mt-1 font-display text-4xl tracking-wide sm:text-5xl" data-testid="case-title">{c.title}</h1>
            <div className="mt-3 flex items-start gap-3">
              <button
                type="button"
                onClick={() => (narrating ? voice.stop() : voice.play('narrator', c.briefing, c.briefingSig))}
                className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/50 text-primary hover:bg-primary/10"
                aria-label={narrating ? 'Stop narration' : 'Play narration'}
              >
                {narrLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : narrating ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <p className="font-type text-[15px] leading-relaxed text-foreground/90">{c.briefing}</p>
            </div>
          </div>
        </section>

        {/* Suspects */}
        <section>
          <h2 className="mb-3 font-type text-sm uppercase tracking-[0.25em] text-muted-foreground">The suspects</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {c.suspects.map((s, i) => {
              const asked = (game.transcripts[s.id] ?? []).filter((l) => l.role === 'user').length
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onInterrogate(s.id)}
                  data-testid={`suspect-${s.id}`}
                  className="group overflow-hidden rounded border border-border bg-card text-left transition-all hover:-translate-y-1 hover:border-primary/60 rise"
                  style={{ animationDelay: `${i * 80}ms` }}
                >
                  <Portrait
                    src={game.images[s.id]}
                    alt={s.name}
                    failed={failedImages.has(s.id)}
                    onRetry={() => onRetryImage(s.id)}
                    className="aspect-[3/4] w-full"
                    label={`No. ${i + 1}`}
                  />
                  <div className="space-y-2 p-4">
                    <div>
                      <p className="font-display text-2xl leading-none tracking-wide">{s.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{s.age} · {s.occupation}</p>
                    </div>
                    <p className="text-sm text-foreground/80">{s.relationship}</p>
                    <p className="font-type text-xs italic text-muted-foreground">“{s.alibi}”</p>
                    <StressMeter value={game.stress[s.id] ?? 0} compact />
                    <p className="flex justify-between pt-1 font-type text-[11px] uppercase tracking-widest text-muted-foreground">
                      <span>{asked}/{RULES.maxQuestionsPerSuspect} questions</span>
                      <span className="text-primary group-hover:underline">Interrogate →</span>
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </div>

      {/* Case file sidebar */}
      <aside className="space-y-4">
        <div className="paper rounded-sm p-5 shadow-xl rise">
          <p className="font-type text-xs uppercase tracking-[0.3em] opacity-60">Coroner's report</p>
          <p className="mt-2 font-display text-2xl tracking-wide">{c.victim.name}</p>
          <p className="mt-1 text-sm">{c.victim.description}</p>
          <dl className="mt-3 space-y-2 font-type text-sm">
            <div>
              <dt className="text-xs uppercase opacity-60">Cause of death</dt>
              <dd>{c.victim.causeOfDeath}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase opacity-60">Time of death</dt>
              <dd>{c.timeOfDeath}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase opacity-60">Scene</dt>
              <dd>{c.crimeScene}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded border border-border bg-card p-5">
          <p className="font-type text-xs uppercase tracking-[0.25em] text-muted-foreground">Evidence log</p>
          <ol className="mt-3 space-y-2 text-sm">
            {c.clues.map((clue, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-type text-primary">{String.fromCharCode(66 + i)}.</span>
                <span>{clue}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded border border-border bg-card p-5">
          <label htmlFor="notes" className="font-type text-xs uppercase tracking-[0.25em] text-muted-foreground">
            Your notebook
          </label>
          <textarea
            id="notes"
            value={game.notes}
            onChange={(e) => onNotes(e.target.value)}
            placeholder="Who lied about what…"
            rows={5}
            className="mt-2 w-full resize-y rounded border border-input bg-background p-2 font-type text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={onAccuse}
          data-testid="accuse-open"
          className="flex w-full items-center justify-center gap-2 rounded bg-blood px-4 py-3 font-display text-2xl tracking-wider text-white transition-transform hover:-translate-y-0.5"
        >
          <Gavel className="h-5 w-5" /> Make an accusation
        </button>
      </aside>
    </div>
  )
}
