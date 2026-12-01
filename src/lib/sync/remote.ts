import type { Row, Table } from '../types'
import type { Cursors, Pulled } from './merge'

/** What the partner should hear about. The server writes the message; the app only says what happened. */
export type Notice = 'vela' | 'papel' | 'hallazgo' | 'final' | 'lumbre'
/** What travels live between the two phones and is never stored. */
export type Signal = 'cambio' | 'guino'

export class RemoteError extends Error {
  /** A permanent failure will fail again if retried (rejected data); a temporary one may pass later. */
  readonly permanent: boolean
  /** The server could not be reached at all (no network), as opposed to a server that answered badly. */
  readonly network: boolean
  constructor(message: string, permanent: boolean, network = false) {
    super(message)
    this.permanent = permanent
    this.network = network
  }
}

export interface Channel {
  send(signal: Signal): void
  close(): void
}

export interface PushKeys {
  endpoint: string
  p256dh: string
  auth: string
}

/** Everything the app needs from a server. Supabase is one; the «ensayo» in the browser is another. */
export interface Remote {
  /** True for the rehearsal server that lives in this browser. */
  readonly ensayo: boolean
  userId(): Promise<string | null>
  onAuth(listener: (userId: string | null) => void): () => void
  signIn(email: string, password: string): Promise<void>
  /** Also without network: then it is only closed on this phone. Fails if this phone still keeps the session. */
  signOut(): Promise<void>
  /** Creates an account. False when the server wants the email confirmed before letting you in. */
  signUp(email: string, password: string): Promise<boolean>
  /** Emails a link back to the app to choose a new password. */
  resetPassword(email: string): Promise<void>
  /** Saves a new password for whoever is signed in. */
  setPassword(password: string): Promise<void>
  /** Someone arrived from a «new password» link: signed in, but should choose one first. Called at once if it already happened. */
  onRecovery(listener: () => void): () => void
  /** Makes sure whoever is signed in has a profile: the first time, nobody has made one for them. */
  ensureProfile(): Promise<void>
  /** My invitation code for whoever reads with me; the same one while it lasts. */
  invite(): Promise<string>
  /** Pairs me with whoever made that invitation. Fails for good with a reason in `message`. */
  acceptInvite(code: string): Promise<void>
  pull(cursors: Cursors): Promise<Pulled>
  push<T extends Table>(table: T, row: Row<T>): Promise<void>
  /** The picture of a thing I can see, or null if it is hidden from me or has not been uploaded yet. */
  photo(id: string): Promise<string | null>
  openSlip(id: string, loved: boolean | null): Promise<void>
  notify(what: Notice, ref: string): Promise<void>
  channel(me: string, partner: string, on: (signal: Signal) => void): Channel
  claimPush(keys: PushKeys): Promise<void>
  dropPush(endpoint: string): Promise<void>
  hasPush(endpoint: string): Promise<boolean>
}

let loading: Promise<Remote> | undefined

/** Supabase when it is configured; otherwise the rehearsal server, so the app always runs. */
export function loadRemote(): Promise<Remote> {
  loading ??= import.meta.env.VITE_SUPABASE_URL
    ? import('./supabaseRemote').then((m) => m.create())
    : import('./demoRemote').then((m) => m.create())
  return loading
}
