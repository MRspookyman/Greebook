import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource/caveat/latin-500.css'
import '../../../src/styles/theme.css'
import '../../../src/styles/room.css'
import '../../../src/styles/library.css'
import '../../../src/styles/alive.css'
import '../ideas/mockup.css'
import '../ideas-2/mockup.css'
import '../../../src/styles/pages.css'
import '../ideas-3/mockup.css'
import './mockup.css'
import { ADA, CLOSED, FROM, MOST } from './data'
import { backTonight, LetterScreen, NEXT, partsOf, PileScreen, RereadScreen, START, type Demo, type ScreenProps } from './screens'

interface Choice {
  id: string
  ask: string
  /** The first one is what I would do, unless it is only a matter of taste. */
  options: Array<[value: string, label: string]>
  taste?: boolean
  why: string
}
interface Idea {
  id: string
  name: string
  short: string
  what: string
  Screen: ComponentType<ScreenProps>
  tryIt: (demo: Demo, set: (changes: Partial<Demo>) => void, pick: Record<string, string>) => ReactNode
  choices: Choice[]
  /** What each choice needs to be seen. */
  show: Record<string, Partial<Demo>>
}

function Buttons<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Array<[T, string]>; onPick: (value: T) => void }) {
  return (
    <div className="rv-control" role="group" aria-label={label}>
      <span>{label}</span>
      <div>{options.map(([v, text]) => <button key={v} type="button" className="chip" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}</div>
    </div>
  )
}

const IDEAS: Idea[] = [
  {
    id: 'carta', name: 'La carta de 2026, completa', short: 'La carta', Screen: LetterScreen,
    what: 'La carta reúne también vuestro cielo, la vela del año y lo que os dejasteis entre páginas. Las notas y las cosas abren su página, y los libros con cinco estrellas se ven por sus portadas.',
    tryIt: (demo, set, pick) => (
      <>
        <Buttons label="Ir a" value={demo.page ? '' : demo.part} options={partsOf(demo, pick)} onPick={(part) => set({ part, page: null, jump: demo.jump + 1 })} />
        <label className="rv-range"><span>{demo.stars === 1 ? 'Un libro' : `${demo.stars} libros`} con cinco estrellas</span><input id="estrellas" type="range" min="0" max={CLOSED} value={demo.stars} disabled={!demo.full} onChange={(e) => set({ stars: Number(e.currentTarget.value), part: 'libros', page: null, jump: demo.jump + 1 })} /></label>
        <Buttons label="Cómo ha ido el año" value={demo.full ? 'lleno' : 'poco'} options={[['lleno', 'Con mucho que contar'], ['poco', 'Con unas pocas noches']]} onPick={(v) => set({ full: v === 'lleno', stars: v === 'lleno' ? 4 : 1, part: 'portada', page: null, jump: demo.jump + 1 })} />
        <p>Pasa las hojas con el dedo o con las flechas. Toca una nota o una cosa para ver su página. Lo que no tengáis no ocupa una hoja: pruébalo con unas pocas noches. Los números, el cielo y la vela los calcula la propia app con un año inventado.</p>
      </>
    ),
    choices: [
      { id: 'lectura', ask: '¿Cómo se lee?', options: [['hojas', 'Hoja a hoja'], ['tiron', 'De un tirón, como ahora']], why: 'Con todo lo nuevo, la carta se alarga. En hojas, cada cosa tiene su sitio y no hay que bajar tanto. Si una hoja tiene mucho, como los libros, se desliza hacia abajo.' },
      { id: 'cosas', ask: '¿Qué cosas salen?', options: [['corazon', 'Las que tienen corazón'], ['todas', 'Todas las que ya habéis descubierto']], why: 'Así ya funciona con las notas, y la carta no se llena. Lo que siga escondido no sale nunca.' },
      { id: 'cielo', ask: '¿Cómo aparece el cielo?', taste: true, options: [['enciende', 'Se enciende noche a noche'], ['ya', 'Ya encendido']], why: 'Las estrellas salen en orden, de enero a hoy, en unos cinco segundos. Cada libro se dibuja después de su última noche. Con las animaciones reducidas en el móvil, aparece ya encendido.' },
    ],
    show: { lectura: { page: null, part: 'portada' }, cosas: { page: null, part: 'cosas', full: true }, cielo: { page: null, part: 'cielo' } },
  },
  {
    id: 'releer', name: 'Releer y encontrarte con lo de entonces', short: 'Releer', Screen: RereadScreen,
    what: 'Cuando relees un libro y apagas la vela, vuelve lo que dejaste la otra vez en las páginas de esa noche, con su fecha. También lo que te dejó tu pareja. No hay que buscarlo.',
    tryIt: (demo, set, pick) => {
      const n = backTonight(demo, pick).length
      return (
        <>
          <Buttons label="Ir a" value={demo.step === 'adios' ? '' : demo.step} options={[['leyendo', 'La velada'], ['hojas', 'Al apagar la vela'], ['libro', 'La ficha del libro']]} onPick={(step) => set({ step: step as Demo['step'], stop: 0, writing: false })} />
          <label className="rv-range"><span>Esta noche lees de la {FROM} a la {demo.to}</span><input id="hasta" type="range" min={FROM + 1} max="180" value={demo.to} onChange={(e) => set({ to: Number(e.currentTarget.value), stop: 0, writing: false })} /></label>
          <button type="button" className="btn btn-soft self-start" onClick={() => set({ step: 'leyendo', to: 96, stop: 0, writing: false, again: {}, peeked: [] })}>Empezar de nuevo</button>
          <p role="status">{n === 0 ? 'Con estas páginas no vuelve nada.' : n === 1 ? 'Con estas páginas vuelve una cosa de 2024.' : `Con estas páginas vuelven ${n} cosas de 2024.`}</p>
          <p>Apaga la vela para verlo en orden. La velada y lo que vuelve siempre se ven de noche. Si {ADA} también te hubiera escondido algo nuevo, lo encontrarías como ahora, y después vendría lo de entonces.</p>
        </>
      )
    },
    choices: [
      { id: 'antes', ask: 'Mientras relees, ¿qué pasa con lo de entonces que aún tienes por delante?', options: [['cerrado', 'Se cierra hasta que llegues'], ['vista', 'Sigue a la vista']], why: 'Si lo ves antes en la ficha o al hojear, ya no te sorprende. Solo se cierra para ti, y «Verla ya» lo abre cuando quieras. Míralo en la ficha del libro.' },
      { id: 'quien', ask: '¿Qué vuelve?', options: [['dos', `Lo tuyo y lo de ${ADA}`], ['mio', 'Solo lo tuyo']], why: `Lo que te dejó ${ADA} también era de esa lectura. Solo vuelve lo que ya habías descubierto.` },
      { id: 'otra', ask: '¿Puedes escribir algo esta vez?', options: [['si', 'Sí, una nota al lado'], ['no', 'No, solo verlo']], why: 'La nota se queda en la misma página, junto a la antigua. Así puedes comparar lo que pensabas con lo que piensas ahora. Es opcional.' },
    ],
    show: { antes: { step: 'libro', writing: false, peeked: [] }, quien: { step: 'hojas', stop: 0, writing: false }, otra: { step: 'hojas', stop: 0, writing: false } },
  },
  {
    id: 'porleer', name: '«Por leer», en una balda', short: 'Por leer', Screen: PileScreen,
    what: 'Los libros por leer se ven como los demás: por sus lomos o por sus portadas. Los siguientes van primero y después los que queréis leer los dos. Al sacar uno, puedes empezarlo o elegirlo como tu siguiente sin entrar en su ficha. Esta parte pasa a llamarse «Por leer», para no confundirla con lo que tenéis por descubrir en «Notas».',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Comparar" value={demo.now ? 'ahora' : 'asi'} options={[['asi', 'Con el cambio'], ['ahora', 'Como está ahora']]} onPick={(v) => set({ now: v === 'ahora', out: null })} />
        <label className="rv-range"><span>{demo.count} libros por leer</span><input id="cuantos" type="range" min="2" max={MOST} value={demo.count} onChange={(e) => set({ count: Number(e.currentTarget.value), out: null })} /></label>
        <p role="status">{demo.height > 0 ? `Los libros ocupan ${(demo.height / 800).toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pantallas de este móvil.` : 'No hay ninguno con estos filtros.'}</p>
        <button type="button" className="btn btn-soft self-start" onClick={() => set({ count: 30, view: null, whose: 'todos', text: '', out: null, next: NEXT, started: [], joined: [], now: false })}>Empezar de nuevo</button>
        <p>Saca un libro tocándolo y prueba a empezarlo o a elegirlo como tu siguiente. Si es solo de {ADA}, puedes apuntarte. El buscador y los filtros de arriba también funcionan. Las cintas dicen quién quiere leerlo.</p>
      </>
    ),
    choices: [
      { id: 'siguiente', ask: '¿Cómo se ven los siguientes?', options: [['frente', 'De frente, en su balda'], ['tumbados', 'Tumbados, con el título a la vista']], why: 'De frente se reconocen enseguida. Tumbados ocupan menos. Para verlos, tiene que haber al menos 7 libros en el ejemplo, o 13 para ver también el de tu pareja.' },
      { id: 'orden', ask: '¿Cómo van los demás?', options: [['grupos', 'Por grupos: los dos, tú y tu pareja'], ['seguido', 'Todos seguidos, en ese mismo orden']], why: 'Con grupos se ve de un vistazo qué podríais leer juntos. Seguidos ocupan algo menos, pero solo los distinguen las cintas.' },
      { id: 'vista', ask: '¿Cómo aparecen al entrar?', options: [['misma', 'Como tengas el resto de la estantería'], ['portadas', 'Siempre por sus portadas']], why: 'Así no hay otro ajuste que recordar. Pero si un libro aún no lo has leído, quizá reconozcas mejor su portada que su lomo. En la maqueta, el resto de la estantería está por lomos.' },
    ],
    show: { siguiente: { now: false, out: null, text: '', whose: 'todos' }, orden: { now: false, out: null, text: '', whose: 'todos' }, vista: { now: false, out: null, view: null } },
  },
]

const VERDICTS: Array<[string, string]> = [['si', 'Me gusta'], ['cambiar', 'Cambiaría algo'], ['no', 'No la quiero']]

interface Review {
  picks: Record<string, Record<string, string>>
  verdicts: Record<string, string>
  notes: Record<string, string>
}
const KEY = 'gb.maquetas.4'

function load(): Review {
  const review: Review = { picks: Object.fromEntries(IDEAS.map((idea) => [idea.id, Object.fromEntries(idea.choices.map((c) => [c.id, c.options[0][0]]))])), verdicts: {}, notes: {} }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Review | null
    if (saved) {
      for (const idea of IDEAS) Object.assign(review.picks[idea.id], saved.picks?.[idea.id])
      review.verdicts = saved.verdicts ?? {}
      review.notes = saved.notes ?? {}
    }
  } catch {
    // Without storage it starts from what I would do.
  }
  return review
}

const summary = (review: Review) =>
  IDEAS.map((idea) => {
    const verdict = review.verdicts[idea.id]
    const note = review.notes[idea.id]?.trim()
    return [
      `${idea.name}: ${VERDICTS.find(([v]) => v === verdict)?.[1] ?? 'Sin decidir'}`,
      ...(verdict === 'no' ? [] : idea.choices.map((c) => `- ${c.ask} ${c.options.find(([v]) => v === review.picks[idea.id][c.id])?.[1]}`)),
      ...(note ? [`- Comentario: ${note}`] : []),
    ].join('\n')
  }).join('\n\n')

const fromHash = () => Math.max(0, IDEAS.findIndex((idea) => `#${idea.id}` === location.hash))

function App() {
  const [at, setAt] = useState(fromHash)
  const [night, setNight] = useState(() => document.documentElement.classList.contains('noche'))
  const [demo, setDemo] = useState<Demo>(START)
  const [review, setReview] = useState(load)
  const [copied, setCopied] = useState<'' | 'si' | 'mano'>('')
  const text = useRef<HTMLTextAreaElement>(null)
  const idea = IDEAS[at]
  const pick = review.picks[idea.id]
  // Always the same one: the screens time things with it.
  const set = useCallback((changes: Partial<Demo>) => setDemo((now) => ({ ...now, ...changes })), [])

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(review)) } catch { /* Only the draft is lost. */ } }, [review])
  useEffect(() => {
    const onHash = () => { if (location.hash) { setAt(fromHash()); setCopied('') } }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const light = (dark: boolean) => { setNight(dark); applyNight(dark) }
  const put = (key: 'verdicts' | 'notes', value: string) => { setCopied(''); setReview((now) => ({ ...now, [key]: { ...now[key], [idea.id]: value } })) }
  const choose = (choice: string, value: string) => {
    setCopied('')
    setReview((now) => ({ ...now, picks: { ...now.picks, [idea.id]: { ...now.picks[idea.id], [choice]: value } } }))
    // Go where the change can be seen.
    set({ ...idea.show[choice], said: '' })
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary(review))
      setCopied('si')
    } catch {
      text.current?.select()
      setCopied('mano')
    }
  }

  return (
    <div className="rv">
      <header className="rv-head">
        <div>
          <h1>La carta, releer y «Por leer»</h1>
          <p>Pruébalas en el móvil, elige cómo las quieres y copia tus decisiones al final. Nada de esto está todavía en la app. Los nombres y los datos son inventados.</p>
        </div>
        <div className="rv-light" role="group" aria-label="Luz">
          <button type="button" className="chip" aria-pressed={!night} onClick={() => light(false)}>Día</button>
          <button type="button" className="chip" aria-pressed={night} onClick={() => light(true)}>Noche</button>
        </div>
      </header>
      <nav className="rv-tabs" aria-label="Ideas">
        {IDEAS.map((item, i) => (
          <a key={item.id} href={`#${item.id}`} aria-current={i === at ? 'page' : undefined}>
            {item.short}{review.verdicts[item.id] && <><span className="sr-only">, decidida</span><i aria-hidden /></>}
          </a>
        ))}
      </nav>
      <main className="rv-main">
        <div className="rv-phone"><idea.Screen key={idea.id} demo={demo} set={set} pick={pick} /></div>
        <div className="rv-panel">
          <section><h2>{idea.name}</h2><p className="rv-what">{idea.what}</p></section>
          <section className="rv-try" aria-label="Probar">{idea.tryIt(demo, set, pick)}</section>
          <section className="rv-choices" aria-label="Decidir">
            {idea.choices.map((choice) => (
              <fieldset key={choice.id}>
                <legend>{choice.ask}</legend>
                <div>
                  {choice.options.map(([value, label], i) => (
                    <label key={value}>
                      <input id={`${idea.id}-${choice.id}-${value}`} type="radio" name={`${idea.id}-${choice.id}`} checked={pick[choice.id] === value} onChange={() => choose(choice.id, value)} />
                      <span>{label}{i === 0 && !choice.taste && <small> recomendada</small>}</span>
                    </label>
                  ))}
                </div>
                <p>{choice.why}</p>
              </fieldset>
            ))}
          </section>
          <section className="rv-verdict">
            <Buttons label="¿Qué te parece?" value={review.verdicts[idea.id] ?? ''} options={VERDICTS} onPick={(v) => put('verdicts', v)} />
            <label><span className="label">¿Cambiarías algo?</span><textarea id={`nota-${idea.id}`} className="field" rows={2} value={review.notes[idea.id] ?? ''} onChange={(event) => put('notes', event.currentTarget.value)} /></label>
            {at < IDEAS.length - 1 && <a className="btn btn-soft" href={`#${IDEAS[at + 1].id}`}>Siguiente: {IDEAS[at + 1].name}</a>}
          </section>
        </div>
      </main>
      <section className="rv-summary">
        <div><h2>Tus decisiones</h2><p>Copia este texto y pégalo en nuestra conversación. Se guarda solo en este navegador.</p></div>
        <textarea ref={text} id="resumen" className="field" readOnly rows={9} aria-label="Resumen de tus decisiones" value={summary(review)} />
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>Copiar mis decisiones</button>
        <p role="status">{copied === 'si' ? 'Copiado.' : copied === 'mano' ? 'No se ha podido copiar solo. El texto está seleccionado: cópialo a mano.' : ''}</p>
      </section>
    </div>
  )
}

// The app's window asks the system whether it is night. Here «Día» and «Noche» answer instead.
const root = document.documentElement
const system = window.matchMedia.bind(window)
const listening = new Set<() => void>()
const asksForNight = /prefers-color-scheme:\s*dark/
const theme = root.getAttribute('data-theme')
root.classList.toggle('noche', theme ? theme === 'dark' : system('(prefers-color-scheme: dark)').matches)
window.matchMedia = (query: string) =>
  asksForNight.test(query)
    ? ({
        get matches() { return root.classList.contains('noche') },
        media: query,
        addEventListener: (_: string, listener: () => void) => void listening.add(listener),
        removeEventListener: (_: string, listener: () => void) => void listening.delete(listener),
      } as unknown as MediaQueryList)
    : system(query)
function applyNight(dark: boolean) {
  root.classList.toggle('noche', dark)
  listening.forEach((listener) => listener())
}

createRoot(document.getElementById('root')!).render(<App />)
