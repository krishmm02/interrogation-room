import { useState } from 'react'
import { Loader2, RotateCcw, X } from 'lucide-react'
import type { GameState } from '../client'
import { RULES } from '../types'
import { Portrait } from './Portrait'
import { cn } from '@/lib/utils'

export function AccuseDialog({
  game,
  busy,
  onClose,
  onSubmit,
}: {
  game: GameState
  busy: boolean
  onClose: () => void
  onSubmit: (suspectId: string, reasoning: string) => void
}) {
  const [pick, setPick] = useState<string | null>(null)
  const [reasoning, setReasoning] = useState('')

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="accuse-title">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t border border-border bg-card p-5 sm:rounded rise">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-type text-xs uppercase tracking-[0.25em] text-blood">No take-backs</p>
            <h2 id="accuse-title" className="font-display text-4xl tracking-wide">Name the killer</h2>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="text-muted-foreground hover:text-foreground" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3">
          {game.case.suspects.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setPick(s.id)}
              data-testid={`accuse-${s.id}`}
              className={cn(
                'overflow-hidden rounded border-2 text-left transition-all',
                pick === s.id ? 'border-blood' : 'border-transparent opacity-70 hover:opacity-100',
              )}
            >
              <Portrait src={game.images[s.id]} alt={s.name} className="aspect-[3/4] w-full" />
              <p className="truncate bg-secondary px-2 py-1.5 font-display text-lg tracking-wide">{s.name}</p>
            </button>
          ))}
        </div>

        <label htmlFor="reasoning" className="mt-5 block font-type text-xs uppercase tracking-[0.25em] text-muted-foreground">
          Your closing argument: motive, method, the lie that gave them away
        </label>
        <textarea
          id="reasoning"
          value={reasoning}
          onChange={(e) => setReasoning(e.target.value.slice(0, RULES.maxReasoningChars))}
          rows={4}
          data-testid="reasoning"
          placeholder="They said they were in the library, but…"
          className="mt-2 w-full rounded border border-input bg-background p-3 font-type text-sm text-foreground placeholder:text-muted-foreground focus:border-blood focus:outline-none"
        />
        <p className="text-right text-[11px] text-muted-foreground">{reasoning.length}/{RULES.maxReasoningChars}</p>

        <button
          type="button"
          disabled={!pick || busy}
          onClick={() => pick && onSubmit(pick, reasoning)}
          data-testid="accuse-submit"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded bg-blood py-3 font-display text-2xl tracking-wider text-white disabled:opacity-40"
        >
          {busy ? <><Loader2 className="h-5 w-5 animate-spin" /> The captain is reading your report…</> : 'Book them'}
        </button>
      </div>
    </div>
  )
}

export function VerdictView({ game, onNewCase }: { game: GameState; onNewCase: () => void }) {
  const v = game.verdict!
  const killer = game.case.suspects.find((s) => s.id === v.solution.killerId)!
  const accused = game.case.suspects.find((s) => s.id === v.accusedId)!

  return (
    <div className="mx-auto max-w-4xl px-4 py-10" data-testid="verdict">
      <div className="relative">
        <div className="paper relative overflow-hidden rounded-sm p-6 shadow-2xl sm:p-10">
          <div className={cn('stamp pointer-events-none absolute right-6 top-12 px-4 py-1 text-4xl sm:right-12 sm:top-14 sm:text-6xl', v.correct ? 'text-[#1f5d3a]' : 'text-blood')} data-testid="verdict-stamp">
            {v.correct ? 'Case closed' : 'Wrong man'}
          </div>
          <p className="font-type text-xs uppercase tracking-[0.3em] opacity-60">Final report · {game.case.title}</p>
          <p className="mt-6 font-type text-sm uppercase opacity-60">Detective rating</p>
          <p className="font-display text-7xl leading-none">{v.score}<span className="text-3xl opacity-50">/100</span></p>
          <p className="mt-1 font-display text-2xl tracking-wide">{v.rank}</p>

          <blockquote className="mt-6 border-l-4 border-[#2a2116]/40 pl-4 font-type text-[15px] leading-relaxed">
            “{v.critique}”
            <footer className="mt-1 text-xs uppercase tracking-widest opacity-60">— The Captain</footer>
          </blockquote>

          <div className="mt-8 grid gap-6 sm:grid-cols-[180px_minmax(0,1fr)]">
            <div>
              <Portrait src={game.images[killer.id]} alt={killer.name} className="aspect-[3/4] w-full grayscale-[30%]" />
              <p className="mt-2 font-display text-2xl leading-none">{killer.name}</p>
              <p className="font-type text-xs uppercase tracking-widest text-blood">The killer</p>
              {!v.correct && <p className="mt-2 text-xs opacity-70">You accused {accused.name}.</p>}
            </div>
            <div className="space-y-3 text-sm">
              <p className="font-type text-[15px] leading-relaxed">{v.solution.explanation}</p>
              <dl className="space-y-2">
                <div><dt className="font-type text-xs uppercase opacity-60">Motive</dt><dd>{v.solution.motive}</dd></div>
                <div><dt className="font-type text-xs uppercase opacity-60">Method</dt><dd>{v.solution.method}</dd></div>
                <div><dt className="font-type text-xs uppercase opacity-60">What gave it away</dt><dd>{v.solution.keyEvidence}</dd></div>
              </dl>
            </div>
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={onNewCase}
        data-testid="new-case"
        className="mx-auto mt-8 flex items-center gap-2 rounded bg-primary px-6 py-3 font-display text-2xl tracking-wider text-primary-foreground"
      >
        <RotateCcw className="h-5 w-5" /> Take another case
      </button>
    </div>
  )
}
