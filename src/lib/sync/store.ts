import { useSyncExternalStore } from 'react'
import { del, get, set } from 'idb-keyval'
import { emptyDb, type Db, type Row, type Table } from '../types'
import { advance, keyOf, mergePull, parentsOf, uploadOrder, type Cursors } from './merge'
import { RemoteError, type Channel, type Notice, type Remote, type Signal } from './remote'

/**
 * The local copy. The interface only ever reads and writes here, instantly; the server is told later.
 *
 * - Every write replaces the row locally and marks it «dirty».
 * - `sync()` uploads dirty rows (ids are born on the phone and everything is an upsert, so retrying is
 *   harmless), then pulls what changed and folds it in without touching rows still waiting to go up.
 * - A row the server refuses for good is never dropped on its own: it waits, set aside, until you retry
 *   or discard it. So do the rows that hang on it, which the server would refuse too.
 * - The whole thing is one object in IndexedDB per person: for two readers it stays tiny.
 */

/** Something to tell the server that isn't a row: opening a slip, or a notice for the partner. */
export type Call =
  | { id: string; kind: 'open'; slip: string; loved: boolean | null }
  | { id: string; kind: 'notify'; what: Notice; ref: string }

/** A row the server refused, kept here as it was. */
interface Held {
  key: string
  /** What the server said; empty for a row held only because the one it hangs on was refused. */
  reason: string
  /** The refused row this one waits on. */
  after?: string
}

interface Local {
  v: 1
  db: Db
  dirty: string[]
  calls: Call[]
  cursors: Cursors
  held: Held[]
}

/** A change the server would not take, with how many others wait on it. */
export interface Refusal {
  key: string
  table: Table
  id: string
  reason: string
  /** Changes held back with it because they hang on it. */
  waiting: number
}

export interface SyncStatus {
  /** Changes made here that the server doesn't have yet. */
  pending: number
  /** The last attempt found no network. */
  offline: boolean
  /** There is network but the server keeps failing; it is retried on its own, a little later each time. */
  failing: boolean
  /** Changes the server refused: each waits for you to retry or discard it. */
  refused: Refusal[]
}

const fresh = (): Local => ({ v: 1, db: emptyDb(), dirty: [], calls: [], cursors: {}, held: [] })
const calm: SyncStatus = { pending: 0, offline: false, failing: false, refused: [] }
/** Where a person's copy of everything lives on this device. */
export const storageKey = (userId: string) => `gb:${userId}`

let remote: Remote | null = null
let me = ''
let local = fresh()
let status = calm
let shownHeld = local.held
let channel: Channel | null = null
let channelWith = ''
let problem: ((message: string) => void) | null = null

const listeners = new Set<() => void>()
const signalListeners = new Set<(signal: Signal) => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function setStatus(changes: Partial<SyncStatus>) {
  if (Object.entries(changes).some(([name, value]) => status[name as keyof SyncStatus] !== value)) {
    status = { ...status, ...changes }
  }
}

function emit() {
  // Notices for the partner are not changes of yours: they don't count as something waiting.
  setStatus({ pending: local.dirty.length + local.calls.filter((call) => call.kind === 'open').length })
  if (local.held !== shownHeld) {
    shownHeld = local.held
    setStatus({
      refused: local.held
        .filter((held) => !held.after)
        .map(({ key, reason }) => {
          const at = key.indexOf(':')
          const waiting = local.held.filter((held) => held.after === key).length
          return { key, table: key.slice(0, at) as Table, id: key.slice(at + 1), reason, waiting }
        }),
    })
  }
  listeners.forEach((listener) => listener())
}

// ── Persistence ──

let saveTimer: ReturnType<typeof setTimeout> | undefined
function saveNow() {
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (me) void set(storageKey(me), local).catch(() => {})
}
function saveSoon() {
  saveTimer ??= setTimeout(saveNow, 200)
}

// ── Reading ──

export const getDb = () => local.db
export const getMe = () => me
export const getSyncStatus = () => status

/** The whole local copy; it is replaced (never mutated) on every change. */
export function useDb(): Db {
  return useSyncExternalStore(subscribe, getDb)
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribe, getSyncStatus)
}

/** Live signals from the partner («guiño»). */
export function onSignal(listener: (signal: Signal) => void): () => void {
  signalListeners.add(listener)
  return () => signalListeners.delete(listener)
}

export function sendSignal(signal: Signal) {
  channel?.send(signal)
}

// ── Writing ──

/** Saves a row here and queues it for the server. */
export function save<T extends Table>(table: T, row: Row<T>) {
  const key = keyOf(table, row.id)
  // Changing a refused row is trying again: it goes back in the queue, and what waited on it with it.
  const back = local.held.filter((held) => held.key === key || held.after === key).map((held) => held.key)
  local = {
    ...local,
    db: { ...local.db, [table]: { ...local.db[table], [row.id]: row } },
    dirty: [...new Set([...local.dirty, ...back, key])],
    held: back.length ? local.held.filter((held) => !back.includes(held.key)) : local.held,
  }
  saveSoon()
  emit()
  syncSoon()
}

export function patch<T extends Table>(table: T, id: string, changes: Partial<Row<T>>) {
  const row = local.db[table][id] as Row<T> | undefined
  if (row) save(table, { ...row, ...changes })
}

/** Updates a row here only, for changes that reach the server some other way (see `enqueue`). */
export function keep<T extends Table>(table: T, row: Row<T>) {
  local = { ...local, db: { ...local.db, [table]: { ...local.db[table], [row.id]: row } } }
  saveSoon()
  emit()
}

/** Forgets a row here, along with whatever was still waiting to be sent about it. */
export function forgetRow(table: Table, id: string) {
  const rows = { ...local.db[table] }
  delete rows[id]
  const key = keyOf(table, id)
  local = {
    ...local,
    db: { ...local.db, [table]: rows },
    dirty: local.dirty.filter((k) => k !== key),
    held: local.held.some((held) => held.key === key) ? local.held.filter((held) => held.key !== key) : local.held,
  }
  saveSoon()
  emit()
}

export function enqueue(call: Call) {
  local = { ...local, calls: [...local.calls, call] }
  saveSoon()
  emit()
  syncSoon()
}

/** A refused change and everything held back because of it. */
const groupOf = (key: string) => local.held.filter((held) => held.key === key || held.after === key).map((held) => held.key)

/** Sends a refused change again as it is now, with what waits on it. */
export function retryRefused(key: string) {
  const group = groupOf(key)
  if (!group.length) return
  group.forEach((k) => backoff.delete(k))
  local = {
    ...local,
    dirty: [...new Set([...local.dirty, ...group])],
    held: local.held.filter((held) => !group.includes(held.key)),
  }
  saveSoon()
  emit()
  void sync()
}

/** Lets a refused change go, and what waited on it: the server's version comes back instead. */
export function discardRefused(key: string) {
  const group = groupOf(key)
  if (!group.length) return
  const db = { ...local.db }
  for (const k of group) {
    const at = k.indexOf(':')
    const table = k.slice(0, at) as Table
    // A profile always exists on the server: the pull brings it back. Anything else may never have got there.
    if (table === 'profiles') continue
    const rows = { ...db[table] }
    delete rows[k.slice(at + 1)]
    db[table] = rows as never
  }
  // Fetch the truth again from scratch.
  local = { ...local, db, held: local.held.filter((held) => !group.includes(held.key)), cursors: {} }
  saveSoon()
  emit()
  void sync()
}

// ── Syncing ──

let running: Promise<void> | null = null
let again = false
let soon: ReturnType<typeof setTimeout> | undefined

function syncSoon() {
  clearTimeout(soon)
  soon = setTimeout(() => void sync(), 350)
}

/** Uploads what is waiting and brings down what changed. Callers share one run. */
export function sync(): Promise<void> {
  again = true
  running ??= (async () => {
    try {
      while (again) {
        again = false
        await once()
      }
    } finally {
      running = null
    }
  })()
  return running
}

// When the server fails (not the network), each thing is tried again a little later each time, up to a limit.
const FIRST_RETRY = 2_000
const LAST_RETRY = 5 * 60_000
const PULL = 'pull'
/** What failed on the server side, by queue key (or `call:<id>`, or `pull`), and when to try it again. */
const backoff = new Map<string, { tries: number; at: number }>()
let retry: ReturnType<typeof setTimeout> | undefined

function later(key: string) {
  const tries = (backoff.get(key)?.tries ?? 0) + 1
  backoff.set(key, { tries, at: Date.now() + Math.min(FIRST_RETRY * 2 ** (tries - 1), LAST_RETRY) })
}

const resting = (key: string, now: number) => (backoff.get(key)?.at ?? 0) > now

/** Wakes the queue when the first thing waiting on the server is due again. */
function scheduleRetry() {
  clearTimeout(retry)
  retry = undefined
  for (const key of backoff.keys()) {
    const gone = key.startsWith('call:')
      ? !local.calls.some((call) => `call:${call.id}` === key)
      : key !== PULL && !local.dirty.includes(key)
    if (gone) backoff.delete(key)
  }
  if (!backoff.size || status.offline) return
  const due = Math.min(...[...backoff.values()].map((entry) => entry.at))
  retry = setTimeout(() => void sync(), Math.max(0, due - Date.now()))
}

/** No network at all, as opposed to a server that answers but fails. */
function unreachable(error: unknown) {
  return !navigator.onLine || !(error instanceof RemoteError) || error.network
}

function forget(key: string) {
  local = { ...local, dirty: local.dirty.filter((k) => k !== key) }
  backoff.delete(key)
}

function hold(key: string, reason: string, after?: string) {
  forget(key)
  local = { ...local, held: [...local.held.filter((held) => held.key !== key), { key, reason, after }] }
}

/**
 * Sends dirty rows and queued calls, oldest dependencies first. Returns whether the partner should look.
 * Without network it stops at once; a failing server only holds up the row that failed and what hangs on it.
 */
async function flush(server: Remote): Promise<boolean> {
  let told = false
  const now = Date.now()
  /** Rows that did not go up this time: what points to them waits too. */
  const behind = new Set<string>()
  for (const { table, id } of uploadOrder(local.dirty)) {
    const key = keyOf(table, id)
    const row = local.db[table][id]
    if (!row) {
      forget(key)
      continue
    }
    const parents = parentsOf(table, row)
    const refused = local.held.find((held) => parents.includes(held.key))
    if (refused) {
      // The server would refuse it too (it points to nothing it has): keep it with the one it hangs on.
      hold(key, '', refused.after ?? refused.key)
      continue
    }
    if (resting(key, now) || parents.some((parent) => behind.has(parent))) {
      behind.add(key)
      continue
    }
    try {
      await server.push(table, row)
    } catch (error) {
      if (unreachable(error)) throw error
      if (error instanceof RemoteError && error.permanent) {
        hold(key, error.message)
        problem?.('Un cambio no se ha podido guardar. Lo tienes en Ajustes.')
      } else {
        later(key)
        behind.add(key)
      }
      continue
    }
    backoff.delete(key)
    told = true
    // Changed again while it was on its way: it stays in the queue.
    if (local.db[table][id] === row) forget(key)
  }
  for (const call of [...local.calls]) {
    const key = `call:${call.id}`
    // Opening slips keeps its order: one that has to wait holds up the ones after it.
    if (resting(key, now)) break
    try {
      if (call.kind === 'open') await server.openSlip(call.slip, call.loved)
      else await server.notify(call.what, call.ref)
    } catch (error) {
      // A notice is a courtesy: it waits only while the phone is really offline, and it never holds up
      // anything else (the function may not even be deployed).
      if (call.kind === 'notify') {
        if (!navigator.onLine) break
      } else if (unreachable(error)) break
      else if (!(error instanceof RemoteError && error.permanent)) {
        later(key)
        break
      }
    }
    backoff.delete(key)
    told ||= call.kind === 'open'
    local = { ...local, calls: local.calls.filter((c) => c.id !== call.id) }
  }
  return told
}

/** Pictures asked for and not there yet: whoever left them may still be uploading. When they were asked for. */
const absent = new Map<string, number>()
const ASK_AGAIN = 45_000
const PHOTOS_AT_ONCE = 6

/** Brings the pictures this phone can see and doesn't have, a few at a time. They never hold up anything else. */
async function bringPhotos(server: Remote, user: string) {
  const now = Date.now()
  const missing = Object.values(local.db.slips).filter(
    (slip) =>
      (slip.thing?.type === 'foto' || slip.thing?.type === 'dibujo') &&
      !slip.locked && !slip.deleted_at && !local.db.photos[slip.id] && now - (absent.get(slip.id) ?? 0) > ASK_AGAIN,
  )
  for (const slip of missing.slice(0, PHOTOS_AT_ONCE)) {
    absent.set(slip.id, now)
    let data: string | null
    try {
      data = await server.photo(slip.id)
    } catch {
      return
    }
    if (me !== user) return
    // It may have been taken out of the book while its picture was on the way.
    if (!data || !local.db.slips[slip.id] || local.db.slips[slip.id].deleted_at) continue
    absent.delete(slip.id)
    const { id, user_id, created_at, updated_at } = slip
    local = { ...local, db: { ...local.db, photos: { ...local.db.photos, [id]: { id, user_id, data, created_at, updated_at, deleted_at: null } } } }
    saveSoon()
    emit()
  }
  if (missing.length > PHOTOS_AT_ONCE) again = true
}

function connect() {
  const partner = local.db.profiles[me]?.partner_id ?? ''
  if (!remote || partner === channelWith) return
  channel?.close()
  channelWith = partner
  channel = partner
    ? remote.channel(me, partner, (signal) => {
        if (signal === 'cambio') void sync()
        else signalListeners.forEach((listener) => listener(signal))
      })
    : null
}

async function once() {
  const server = remote
  const user = me
  if (!server || !user) return
  try {
    const told = await flush(server)
    const pulled = await server.pull(local.cursors)
    if (me !== user) return
    backoff.delete(PULL)
    const before = local.db.profiles[user]?.partner_id ?? null
    local = {
      ...local,
      db: mergePull(
        local.db,
        new Set([...local.dirty, ...local.held.map((held) => held.key)]),
        pulled,
        local.calls.filter((call) => call.kind === 'open'),
      ),
      cursors: advance(local.cursors, pulled),
    }
    // Just paired: everything of theirs is older than my cursors. Start over to bring it all down.
    if ((local.db.profiles[user]?.partner_id ?? null) !== before && Object.keys(local.cursors).length) {
      local = { ...local, cursors: {} }
      again = true
    }
    setStatus({ offline: false })
    connect()
    if (told) channel?.send('cambio')
    emit()
    await bringPhotos(server, user)
    if (me !== user) return
  } catch (error) {
    if (me !== user) return
    const offline = unreachable(error)
    if (!offline) later(PULL)
    setStatus({ offline })
  }
  scheduleRetry()
  setStatus({ failing: backoff.size > 0 })
  saveSoon()
  emit()
}

// ── Lifecycle ──

function wake() {
  if (document.visibilityState === 'visible') void sync()
  else saveNow()
}
let heartbeat: ReturnType<typeof setInterval> | undefined

/** Loads this person's local copy and starts keeping it in step with the server. */
export async function openStore(server: Remote, userId: string, onProblem: (message: string) => void) {
  remote = server
  me = userId
  problem = onProblem
  local = fresh()
  try {
    // Copies saved before refused rows were kept have no `held`.
    const stored = await get<Omit<Local, 'held'> & Partial<Pick<Local, 'held'>>>(storageKey(userId))
    if (stored?.v === 1 && me === userId) local = { ...stored, db: { ...emptyDb(), ...stored.db }, held: stored.held ?? [] }
  } catch {
    // Without IndexedDB (private windows) the app still works for as long as it stays open.
  }
  emit()
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pagehide', saveNow)
  heartbeat = setInterval(wake, 60_000)
  // Returning readers can open their local room even while the network is unreachable.
  if (local.db.profiles[userId]) void sync()
  else await sync()
}

/** Forgets a person's copy of everything on this device. Close the store first, or it would be saved again. */
export async function wipeStore(userId: string) {
  await del(storageKey(userId)).catch(() => {})
}

export function closeStore() {
  clearTimeout(saveTimer)
  clearTimeout(soon)
  clearTimeout(retry)
  clearInterval(heartbeat)
  saveTimer = undefined
  retry = undefined
  backoff.clear()
  absent.clear()
  window.removeEventListener('online', wake)
  document.removeEventListener('visibilitychange', wake)
  window.removeEventListener('pagehide', saveNow)
  channel?.close()
  channel = null
  channelWith = ''
  me = ''
  local = fresh()
  status = calm
  shownHeld = local.held
  emit()
}
