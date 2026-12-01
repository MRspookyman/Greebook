import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { draftName, draftOf, forgetDrafts, keepDraft } from './drafts'

const stored = new Map<string, string>()
const storage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
}

beforeEach(() => vi.stubGlobal('localStorage', storage))
afterEach(() => {
  forgetDrafts()
  stored.clear()
  vi.unstubAllGlobals()
})

describe('lo que se queda a medias', () => {
  const note = draftName.note('yo', 'canto')

  it('sigue ahí, con su página y escondido si lo estaba, hasta que se guarda', () => {
    keepDraft(note, { body: 'Qué bonito', page: '96', hidden: true })
    keepDraft(draftName.review('yo', 'canto'), { body: 'Me ha gustado' })
    expect(draftOf(note)).toEqual({ body: 'Qué bonito', page: '96', hidden: true })
    keepDraft(note, null)
    expect([draftOf(note), draftOf(draftName.review('yo', 'canto'))?.body]).toEqual([null, 'Me ha gustado'])
  })

  it('no se mezcla con lo de otra persona, otro libro ni otra página', () => {
    keepDraft(note, { body: 'Mía' })
    for (const other of [draftName.note('tu', 'canto'), draftName.note('yo', 'nada'), draftName.note('yo', 'canto', 0), draftName.edit('yo', 'canto')]) {
      expect(draftOf(other)).toBeNull()
    }
  })

  it('al cerrar sesión se olvida todo', () => {
    keepDraft(note, { body: 'Mía' })
    forgetDrafts()
    expect([draftOf(note), stored.size]).toEqual([null, 0])
  })

  it('sin almacenamiento, o con algo roto en él, sigue mientras la app esté abierta', () => {
    const broken = () => {
      throw new Error('no se puede')
    }
    vi.stubGlobal('localStorage', { getItem: broken, setItem: broken, removeItem: broken })
    keepDraft(note, { body: 'Mía' })
    expect(draftOf(note)?.body).toBe('Mía')
    vi.stubGlobal('localStorage', storage)
    stored.set('gb.borradores', '{roto')
    expect(draftOf(note)?.body).toBe('Mía')
  })
})
