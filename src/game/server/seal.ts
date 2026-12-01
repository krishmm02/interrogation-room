/**
 * Stateless case storage: no database, and the browser still can't cheat.
 *
 * A generated case contains the answer (who did it) and every suspect's
 * secret. Instead of storing it server-side, the worker encrypts it with
 * AES-256-GCM under a key derived from the CASE_SEAL_KEY app secret and hands
 * the browser an opaque token. Every later action (interrogate, accuse, …)
 * sends the token back and the worker decrypts it. GCM is authenticated, so a
 * tampered token fails to open rather than decrypting to attacker-chosen data.
 *
 * The same root secret also derives an HMAC key used to sign text the
 * narrator/suspects are allowed to speak, so the TTS action cannot be used as
 * a free text-to-speech endpoint. (Voices are now browser-side, so the
 * signature is only used as a stable id for each line.)
 */

import type { SealedCase } from '../types.js'

const enc = new TextEncoder()
const dec = new TextDecoder()

/** Tokens older than this are refused; a case is a single sitting. */
export const CASE_TTL_MS = 1000 * 60 * 60 * 24

interface Keys {
  aes: CryptoKey
  hmac: CryptoKey
}

const keyCache = new Map<string, Promise<Keys>>()

function deriveKeys(rootSecret: string): Promise<Keys> {
  let cached = keyCache.get(rootSecret)
  if (!cached) {
    cached = (async () => {
      const root = await crypto.subtle.importKey('raw', enc.encode(rootSecret), 'HKDF', false, [
        'deriveKey',
      ])
      const hkdf = (info: string) => ({
        name: 'HKDF',
        hash: 'SHA-256',
        salt: enc.encode('interrogation-room/v1'),
        info: enc.encode(info),
      })
      const aes = await crypto.subtle.deriveKey(
        hkdf('case-seal'),
        root,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
      )
      const hmac = await crypto.subtle.deriveKey(
        hkdf('speech-sig'),
        root,
        { name: 'HMAC', hash: 'SHA-256', length: 256 },
        false,
        ['sign', 'verify'],
      )
      return { aes, hmac }
    })()
    keyCache.set(rootSecret, cached)
  }
  return cached
}

function requireSecret(secret: string | undefined): string {
  // Fail closed: without the secret there is no safe way to hide the answer.
  if (!secret || secret.length < 32) {
    throw new Error('CASE_SEAL_KEY is not configured (set it in the Vercel project environment variables).')
  }
  return secret
}

function toB64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64Url(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export async function sealCase(secret: string | undefined, data: SealedCase): Promise<string> {
  const { aes } = await deriveKeys(requireSecret(secret))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, enc.encode(JSON.stringify(data))),
  )
  const out = new Uint8Array(iv.length + ct.length)
  out.set(iv)
  out.set(ct, iv.length)
  return toB64Url(out)
}

export type OpenResult = { ok: true; data: SealedCase } | { ok: false; error: string }

/** Decrypts and validates a token for the calling user. Never throws on bad input. */
export async function openCase(
  secret: string | undefined,
  token: unknown,
  userId: string,
): Promise<OpenResult> {
  if (typeof token !== 'string' || token.length < 40 || token.length > 60_000) {
    return { ok: false, error: 'Missing or malformed case token.' }
  }
  const { aes } = await deriveKeys(requireSecret(secret))
  let data: SealedCase
  try {
    const raw = fromB64Url(token)
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: raw.slice(0, 12) },
      aes,
      raw.slice(12),
    )
    data = JSON.parse(dec.decode(pt)) as SealedCase
  } catch {
    return { ok: false, error: 'This case file has been tampered with or is from another server.' }
  }
  if (data.v !== 1) return { ok: false, error: 'Unsupported case version.' }
  // Bound to the detective who opened it, so a token can't be shared to spend
  // someone else's quota or replayed by another account.
  if (data.userId !== userId) return { ok: false, error: 'This case file belongs to another detective.' }
  if (Date.now() - data.issuedAt > CASE_TTL_MS) {
    return { ok: false, error: 'This case has gone cold (older than 24 hours). Open a new one.' }
  }
  return { ok: true, data }
}

/** NUL-separated so ("a","bc") and ("ab","c") can never collide. */
function speechPayload(caseId: string, speaker: string, text: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(enc.encode(`${caseId}\u0000${speaker}\u0000${text}`))
}

export async function signSpeech(
  secret: string | undefined,
  caseId: string,
  speaker: string,
  text: string,
): Promise<string> {
  const { hmac } = await deriveKeys(requireSecret(secret))
  const sig = await crypto.subtle.sign('HMAC', hmac, speechPayload(caseId, speaker, text))
  return toB64Url(new Uint8Array(sig))
}

export async function verifySpeech(
  secret: string | undefined,
  caseId: string,
  speaker: string,
  text: string,
  sig: unknown,
): Promise<boolean> {
  if (typeof sig !== 'string' || sig.length > 100) return false
  const { hmac } = await deriveKeys(requireSecret(secret))
  try {
    return await crypto.subtle.verify('HMAC', hmac, fromB64Url(sig), speechPayload(caseId, speaker, text))
  } catch {
    return false
  }
}
