/** What each notice says. No dependencies: the app's tests import this file too. */

export interface Push {
  title: string
  body: string
  url: string
  tag: string
  /** Arrives without sound or vibration. */
  quiet?: boolean
}

export const excerpt = (text: string, max = 90) => {
  const clean = text.trim().replace(/\s+/g, ' ')
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

/** «Javier te ha dejado lumbre». A quiet one: it is an invitation, not a reminder. */
export function emberNotice(name: string): Push {
  return { title: `🔥 ${name} te ha dejado lumbre`, body: 'Tu vela puede prender con la suya.', url: '/', tag: 'lumbre', quiet: true }
}

/** «Laura ha encendido su vela». */
export function candleNotice(name: string, book: string | null): Push {
  return {
    title: `🕯️ ${name} ha encendido su vela`,
    body: book ? `Está leyendo «${book}». ¿Enciendes la tuya?` : '¿Enciendes la tuya?',
    url: '/',
    tag: 'vela',
  }
}

export interface SlipNotice {
  name: string
  book: string
  bookId: string
  kind: 'cita' | 'nota' | 'prediccion' | 'carta' | 'cosa'
  page: number | null
  body: string
  /** Folded for whoever receives the notice: its text must not travel. */
  locked: boolean
}

/** «Javier ha dejado una nota». A note hidden until its page never travels with its text. */
export function slipNotice({ name, book, bookId, kind, page, body, locked }: SlipNotice): Push {
  // What a thing is (a photo, a flower…) is never told: it is found.
  if (kind === 'cosa') {
    return {
      title: `🌿 ${name} ha dejado algo entre páginas`,
      body: locked ? `«${book}»${page != null ? `, hacia la página ${page}` : ''}. Lo encontrarás al llegar.` : `«${book}»${page != null ? `, página ${page}` : ''}.`,
      url: `/libro/${bookId}#papeles`,
      tag: `papel:${bookId}`,
    }
  }
  return {
    title: `📄 ${name} ha dejado una nota`,
    body: locked
      ? `«${book}»${page != null ? `, hacia la página ${page}` : ''}. La encontrarás al llegar.`
      : `«${book}»: ${excerpt(body)}`,
    url: `/libro/${bookId}#papeles`,
    tag: `papel:${bookId}`,
  }
}

/** «Laura ha leído tu nota». */
export function foundNotice(name: string, book: string, bookId: string, thing = false): Push {
  return {
    title: thing ? `🌿 ${name} ha encontrado lo que dejaste` : `📄 ${name} ha leído tu nota`,
    body: `«${book}»`,
    url: `/libro/${bookId}#papeles`,
    tag: `hallazgo:${bookId}`,
  }
}

/** «Javier ha terminado Rayuela». */
export function finishedNotice(name: string, book: string, bookId: string, bothDone: boolean): Push {
  return {
    title: `📗 ${name} ha terminado «${book}»`,
    body: bothDone ? 'Lo habéis cerrado los dos.' : 'Ya está en vuestra estantería.',
    url: `/libro/${bookId}`,
    tag: `final:${bookId}`,
  }
}
