import { useState } from 'react'
import { chooseCity, setAnniversary } from '@/lib/actions'
import { isoDate } from '@/lib/time'
import { searchCities, type FoundCity } from '@/lib/weather'
import { usePeople } from '@/session'

/** «La ventana»: whose weather it shows, and the day the two fireflies come. */
export function WindowSettings() {
  const { me, partner } = usePeople()
  const [choosing, setChoosing] = useState(false)
  const [name, setName] = useState('')
  const [found, setFound] = useState<FoundCity[] | null>(null)
  const [state, setState] = useState<'' | 'buscando' | 'fallo'>('')
  const open = choosing || !me.city

  const search = async () => {
    if (name.trim().length < 2 || state === 'buscando') return
    setState('buscando')
    setFound(null)
    try {
      setFound(await searchCities(name))
      setState('')
    } catch {
      setState('fallo')
    }
  }
  const choose = ({ name: city, lat, lon }: FoundCity) => {
    chooseCity({ name: city, lat, lon })
    setChoosing(false)
    setFound(null)
    setName('')
  }

  const theirs = !me.anniversary && partner?.anniversary
  return (
    <section id="ventana" className="mt-10 scroll-mt-6 border-t border-rule pt-6">
      <h2 className="title">La ventana</h2>
      <p className="quiet mt-2 text-[16px]">Detrás de las velas se ve el tiempo que hace de verdad en tu ciudad. Si llueve o hace frío, el cristal se empaña{partner && ` y podéis escribir en él`}. Cada noche recuerda también su tiempo.</p>
      {me.city && (
        <p className="mt-4 flex flex-wrap items-center gap-x-4">
          <span className="text-[19px]">{me.city.name}</span>
          <button type="button" className="btn btn-text" onClick={() => setChoosing(!choosing)}>
            {choosing ? 'Dejarla' : 'Cambiar'}
          </button>
          <button type="button" className="btn btn-text" onClick={() => { chooseCity(null); setChoosing(false) }}>
            Quitar
          </button>
        </p>
      )}
      {open && (
        <form
          role="search"
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault()
            void search()
          }}
        >
          <label className="label" htmlFor="ciudad">
            Tu ciudad
          </label>
          <div className="flex gap-2">
            <input id="ciudad" className="field min-w-0 flex-1" type="search" enterKeyHint="search" autoComplete="off" maxLength={60} value={name} onChange={(event) => setName(event.currentTarget.value)} />
            <button className="btn btn-soft flex-none !px-5" disabled={name.trim().length < 2 || state === 'buscando'} aria-busy={state === 'buscando'}>
              Buscar
            </button>
          </div>
          <p role="status" className="quiet mt-2 text-[16px] empty:hidden">
            {state === 'buscando' ? 'Buscando…' : state === 'fallo' ? 'No he podido buscarla. Revisa la conexión y prueba otra vez.' : found?.length === 0 ? 'No encuentro esa ciudad.' : ''}
          </p>
          {found && found.length > 0 && (
            <ul className="mt-2 flex flex-col">
              {found.map((city) => (
                <li key={`${city.name}${city.lat}${city.lon}`} className="border-b border-rule">
                  <button type="button" className="min-h-12 w-full py-2 text-left leading-snug" onClick={() => choose(city)}>
                    {city.name}
                    {city.region && <span className="quiet block text-[15px]">{city.region}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
      )}
      <p className="quiet mt-3 text-[15px]">
        No se usa el GPS. La ciudad se guarda en tu cuenta{partner ? `, y ${partner.name} también puede verla` : ''}. El tiempo se pide a{' '}
        <a href="https://open-meteo.com/en/terms" target="_blank" rel="noreferrer" className="underline underline-offset-2">
          Open-Meteo
        </a>
        , que recibe el nombre que buscas, las coordenadas aproximadas de la ciudad y, como cualquier página, la IP de tu móvil. Puede guardarlas hasta 90 días.
      </p>

      {partner && (
        <div className="mt-6">
          <label className="label" htmlFor="aniversario">
            Vuestro aniversario
          </label>
          <input
            id="aniversario"
            className="field"
            type="date"
            max={isoDate(new Date())}
            value={me.anniversary ?? partner.anniversary ?? ''}
            onChange={(event) => setAnniversary(event.currentTarget.value || null)}
          />
          <p className="quiet mt-2 text-[16px]">{theirs ? `La fecha la ha puesto ${partner.name}. ` : ''}Cada año, ese día, fíjate en la ventana. También arderá la vela de los dos.</p>
        </div>
      )}
    </section>
  )
}
