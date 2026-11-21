/**
 * Landing page — STATIC (top-level of src/pages, no DeepSpace providers),
 * prerendered at build so crawlers and link previews get real content.
 */

import { Link } from 'react-router-dom'
import { Seo } from '../components/Seo'
import { seo } from '../seo'

const STEPS = [
  { n: '01', title: 'A fresh case, every time', body: 'Claude writes the victim, three suspects with motives and secrets, the evidence, and exactly one flaw in the killer’s alibi.' },
  { n: '02', title: 'Faces and voices', body: 'Every suspect gets a mugshot developed by Gemini and a voice of their own from ElevenLabs. They talk back.' },
  { n: '03', title: 'They lie. Push.', body: 'Each suspect is a separate AI actor that only knows its own secrets. Present evidence, catch contradictions, watch the stress meter climb.' },
  { n: '04', title: 'Make the call', body: 'Name the killer and argue your case. The verdict is final, and the captain grades your reasoning.' },
]

export default function Landing() {
  return (
    <>
      <Seo {...seo} path="/" />
      <div data-testid="static-landing" className="lamp grain min-h-screen text-foreground">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
          <span className="font-display text-xl tracking-[0.12em] text-primary flicker">Interrogation Room</span>
          <nav className="flex items-center gap-5 text-sm text-muted-foreground">
            <Link to="/how-it-works" className="hover:text-foreground">How it works</Link>
            <Link to="/play" className="rounded border border-primary/60 px-3 py-1.5 text-primary hover:bg-primary/10">Play</Link>
          </nav>
        </header>

        <main className="mx-auto max-w-6xl px-4">
          <section className="grid items-center gap-10 py-14 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:py-24">
            <div className="rise">
              <p className="font-type text-sm uppercase tracking-[0.3em] text-primary">An AI noir detective game</p>
              <h1 className="mt-4 font-display text-6xl leading-[0.92] tracking-wide sm:text-8xl">
                Everybody&rsquo;s lying.
                <br />
                <span className="text-primary">One of them</span> killed.
              </h1>
              <p className="mt-6 max-w-lg text-base text-muted-foreground sm:text-lg">
                Interrogate three AI suspects who have secrets to protect. They speak in their own voices,
                dodge your questions, and crack when you find the lie. Every case is new.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/play"
                  data-testid="landing-play"
                  className="rounded bg-primary px-7 py-3 font-display text-2xl tracking-wider text-primary-foreground transition-transform hover:-translate-y-0.5"
                >
                  Take the case
                </Link>
                <span className="text-sm text-muted-foreground">Free · sign in to play · about 10 minutes per case</span>
              </div>
            </div>

            <div className="paper relative rotate-[1.5deg] rounded-sm p-6 shadow-2xl rise" style={{ animationDelay: '120ms' }} aria-hidden="true">
              <p className="font-type text-xs uppercase tracking-[0.3em] opacity-60">Transcript · Interview room 2</p>
              <div className="mt-4 space-y-3 font-type text-[15px] leading-relaxed">
                <p><span className="opacity-60">DET.</span> You said you were on deck at midnight. The steward says the deck was locked at eleven.</p>
                <p><span className="opacity-60">SUSPECT.</span> <em className="opacity-70">*laughs, too quickly*</em> Then the steward is mistaken. Or bribed. Ask him which.</p>
                <p><span className="opacity-60">DET.</span> Then explain the salt water on your shoes.</p>
                <p><span className="opacity-60">SUSPECT.</span> <em className="opacity-70">*long silence*</em> &hellip;I want to speak to my attorney.</p>
              </div>
              <div className="stamp absolute -bottom-4 -right-3 bg-transparent px-3 py-0.5 text-3xl text-blood">Stress 91%</div>
            </div>
          </section>

          <section className="grid gap-px overflow-hidden rounded border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="bg-card p-6">
                <p className="font-type text-sm text-primary">{s.n}</p>
                <h2 className="mt-2 font-display text-2xl tracking-wide">{s.title}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
              </div>
            ))}
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-3 py-10 text-xs text-muted-foreground">
            <span>Fictional cases. Any resemblance to real persons is a coincidence the AI will deny.</span>
            <Link to="/how-it-works" className="hover:text-foreground">How it&rsquo;s built →</Link>
          </footer>
        </main>
      </div>
    </>
  )
}
