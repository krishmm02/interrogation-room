import { useEffect, useState } from 'react'
import { Dices } from 'lucide-react'
import { SETTINGS, type SettingId } from '../types'
import { cn } from '@/lib/utils'

const LOADING_LINES = [
  'Dispatch is on the line…',
  'Pulling the coroner out of bed…',
  'Rounding up the usual suspects…',
  'Somebody is already lying to you…',
  'Dusting the scene for prints…',
  'Typing up the case file…',
]

export function CaseSetup({ onOpen, busy }: { onOpen: (setting: SettingId) => void; busy: boolean }) {
  const [setting, setSetting] = useState<SettingId>('random')

  if (busy) return <CaseLoading />

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16 rise">
      <p className="font-type text-sm uppercase tracking-[0.3em] text-primary">Homicide · Night shift</p>
      <h1 className="mt-3 font-display text-5xl leading-none tracking-wide text-foreground sm:text-7xl">
        A body. Three suspects.
        <br />
        <span className="text-primary">One liar who did it.</span>
      </h1>
      <p className="mt-5 max-w-xl text-base text-muted-foreground">
        Every case is written fresh by AI, from the victim down to the flaw in the killer's alibi.
        The suspects are AI actors with secrets of their own. They'll lie to protect themselves,
        crack under the right question, and talk back in their own voices.
      </p>

      <h2 className="mt-10 font-type text-sm uppercase tracking-[0.2em] text-muted-foreground">Pick your beat</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {[...SETTINGS, { id: 'random' as const, label: 'Surprise me' }].map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSetting(s.id)}
            data-testid={`setting-${s.id}`}
            className={cn(
              'flex items-center gap-2 rounded border px-3 py-3 text-left text-sm transition-colors',
              setting === s.id
                ? 'border-primary bg-primary/10 text-foreground'
                : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
            )}
          >
            {s.id === 'random' && <Dices className="h-4 w-4 shrink-0 text-primary" />}
            {s.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onOpen(setting)}
        data-testid="open-case"
        className="mt-8 inline-flex items-center gap-3 rounded bg-primary px-6 py-3 font-display text-2xl tracking-wider text-primary-foreground transition-transform hover:-translate-y-0.5"
      >
        Open the case file
      </button>
      <p className="mt-3 text-xs text-muted-foreground">Writing a case takes about 20–40 seconds.</p>
    </div>
  )
}

function CaseLoading() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % LOADING_LINES.length), 3200)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center" data-testid="case-loading">
      <div className="paper w-full max-w-md rotate-[-1deg] rounded-sm p-8 shadow-2xl">
        <p className="font-type text-xs uppercase tracking-[0.3em] opacity-60">Case file · in progress</p>
        <p key={i} className="caret mt-4 font-type text-xl rise">{LOADING_LINES[i]}</p>
      </div>
    </div>
  )
}
