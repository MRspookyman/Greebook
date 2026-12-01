/**
 * What is half written: closing its sheet, going back or leaving the app must not lose it. Each one is kept on
 * this phone, under its own name, until it is saved or discarded. Signing out forgets them all.
 */
export interface Draft {
  body: string
  /** The page it was being written for. */
  page?: string
  /** Being written to stay hidden: coming back to it must not leave it in sight. */
  hidden?: boolean
}

const KEY = 'gb.borradores'
// Without storage they are at least kept while the app is open.
let here: Record<string, Draft> = {}

function read(): Record<string, Draft> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return stored && typeof stored === 'object' ? (stored as Record<string, Draft>) : here
  } catch {
    return here
  }
}

function write(drafts: Record<string, Draft>) {
  here = drafts
  try {
    if (Object.keys(drafts).length) localStorage.setItem(KEY, JSON.stringify(drafts))
    else localStorage.removeItem(KEY)
  } catch {
    // It is still kept while the app is open.
  }
}

export function draftOf(name: string): Draft | null {
  const draft = read()[name]
  return typeof draft?.body === 'string' ? draft : null
}

/** Keeps what is written so far; null once there is nothing left to keep. */
export function keepDraft(name: string, draft: Draft | null) {
  const { [name]: _, ...others } = read()
  write(draft ? { ...others, [name]: draft } : others)
}

export function forgetDrafts() {
  write({})
}

/** What the draft of something is called. One of the whole book is the same wherever it is written. */
export const draftName = {
  note: (me: string, bookId: string, beside?: number) => `${me}:nota:${bookId}${beside == null ? '' : `:${beside}`}`,
  review: (me: string, bookId: string) => `${me}:valoracion:${bookId}`,
  edit: (me: string, slipId: string) => `${me}:cambio:${slipId}`,
}
