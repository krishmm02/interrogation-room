/**
 * Browser side of the game: calling server actions and keeping the current
 * case in IndexedDB.
 *
 * Why IndexedDB and not a DeepSpace collection: a case is single-player,
 * short-lived, and mostly ~1 MB generated images. Persisting it server-side
 * would add a database (and storage cost) whose only job is surviving a page
 * refresh. IndexedDB does that locally; the sealed token keeps it cheat-proof.
 */

import { getAuthToken } from 'deepspace'
import type { PublicCase, Verdict } from './types'

export type ActionOk<T> = { success: true; data: T }
export type ActionErr = { success: false; error: string }

export async function callAction<T>(name: string, params: Record<string, unknown>): Promise<ActionOk<T> | ActionErr> {
  try {
    const token = await getAuthToken()
    const res = await fetch(`/api/actions/${name}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(params),
    })
    if (res.status === 401) return { success: false, error: 'Your session expired. Sign in again.' }
    const body = (await res.json().catch(() => null)) as ActionOk<T> | ActionErr | null
    if (!body) return { success: false, error: `Server error (${res.status}).` }
    return body
  } catch {
    return { success: false, error: 'Lost the line to the precinct. Check your connection.' }
  }
}

export interface Line {
  role: 'user' | 'assistant'
  content: string
  stage?: string
  stress?: number
  sig?: string
}

export interface GameState {
  token: string
  case: PublicCase
  images: Record<string, string>
  transcripts: Record<string, Line[]>
  stress: Record<string, number>
  notes: string
  verdict?: Verdict
}

const DB = 'interrogation-room'
const STORE = 'game'
const KEY = 'current'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function loadGame(): Promise<GameState | null> {
  try {
    const db = await openDb()
    return await new Promise((resolve) => {
      const req = db.transaction(STORE).objectStore(STORE).get(KEY)
      req.onsuccess = () => resolve((req.result as GameState | undefined) ?? null)
      req.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}

export async function saveGame(state: GameState | null): Promise<void> {
  try {
    const db = await openDb()
    const tx = db.transaction(STORE, 'readwrite')
    if (state) tx.objectStore(STORE).put(state, KEY)
    else tx.objectStore(STORE).delete(KEY)
  } catch {
    // Private mode / blocked storage: the game still works, it just won't survive a refresh.
  }
}

/** Voice preference is a per-browser convenience. */
export function getVoicePref(): boolean {
  try {
    return localStorage.getItem('ir-voice') !== 'off'
  } catch {
    return true
  }
}
export function setVoicePref(on: boolean): void {
  try {
    localStorage.setItem('ir-voice', on ? 'on' : 'off')
  } catch {
    /* ignore */
  }
}
