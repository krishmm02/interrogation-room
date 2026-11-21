/**
 * /how-it-works — STATIC explainer of the architecture, for players and reviewers.
 */

import { Link } from 'react-router-dom'
import { Seo } from '../components/Seo'
import { seo } from '../seo'

const ROWS = [
  {
    title: 'Claude writes the case and plays the suspects',
    body: 'One Claude Sonnet call authors a fair-play mystery as strict JSON: victim, three suspects, evidence, and the solution. During interrogation each suspect is a separate Claude Haiku actor whose prompt contains the public facts and only that suspect’s private sheet. Innocent suspects genuinely don’t know who did it, so no clever prompt can make them give it away.',
    tag: 'anthropic/chat-completion',
  },
  {
    title: 'Gemini develops the photos',
    body: 'Mugshots and the crime-scene photo are generated from descriptions inside the sealed case. The browser only says which photo it wants and the server writes the prompt, so the app can’t be used as a free image generator.',
    tag: 'gemini/generate-image',
  },
  {
    title: 'ElevenLabs gives everyone a voice',
    body: 'Each suspect is assigned a distinct voice when the case is written. Every line a suspect speaks is HMAC-signed by the server, and the voice action only reads signed lines aloud, never arbitrary text.',
    tag: 'elevenlabs/generate-speech',
  },
  {
    title: 'No database for the game, and still no cheating',
    body: 'The full case, answer included, is encrypted with AES-256-GCM under an app secret and handed to your browser as an opaque token. Every action sends it back to be decrypted on the server. Open devtools all you like: the killer’s name isn’t in there. The only thing stored server-side is a per-player daily usage counter, so nobody can drain the precinct’s budget.',
    tag: 'server actions · secrets',
  },
]

export default function HowItWorks() {
  return (
    <>
      <Seo {...seo} title="How it works | Interrogation Room" path="/how-it-works" />
      <div className="lamp grain min-h-screen text-foreground">
        <header className="mx-auto flex max-w-4xl items-center justify-between px-4 py-5">
          <Link to="/" className="font-display text-xl tracking-[0.12em] text-primary">Interrogation Room</Link>
          <Link to="/play" className="rounded border border-primary/60 px-3 py-1.5 text-sm text-primary hover:bg-primary/10">Play</Link>
        </header>
        <main className="mx-auto max-w-4xl px-4 pb-16">
          <p className="mt-8 font-type text-sm uppercase tracking-[0.3em] text-primary">Case notes</p>
          <h1 className="mt-2 font-display text-5xl tracking-wide sm:text-6xl">How the precinct runs</h1>
          <p className="mt-4 max-w-2xl text-muted-foreground">
            Interrogation Room runs on DeepSpace: Cloudflare Workers, DeepSpace auth, server actions, and the
            integration proxy. That proxy means the app holds no Anthropic, Google or ElevenLabs API keys at all.
          </p>
          <div className="mt-10 space-y-4">
            {ROWS.map((r) => (
              <section key={r.title} className="rounded border border-border bg-card p-6">
                <p className="font-type text-xs uppercase tracking-[0.2em] text-primary">{r.tag}</p>
                <h2 className="mt-1 font-display text-3xl tracking-wide">{r.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{r.body}</p>
              </section>
            ))}
          </div>
        </main>
      </div>
    </>
  )
}
