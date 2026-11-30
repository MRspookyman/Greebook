# Desplegar Greenbook

Dos piezas: **Supabase** (cuentas, datos, tiempo real, avisos) y **Cloudflare** (la app, que son archivos
estáticos). Nada más.

## 1. Supabase

### Si ya teníais el Greenbook anterior

1. Supabase → **SQL Editor** → pega entero `supabase/migrations/0001_greenbook.sql` → **Run**. Después, igual,
   `supabase/migrations/0002_siguiente.sql`, `0003_notas_abiertas.sql`, `0004_notas_ocultas.sql`,
   `0005_portadas_con_foto.sql`, `0006_emparejar.sql`, `0007_vela_en_pausa.sql`,
   `0008_notas_sin_marcapaginas.sql`, `0009_relecturas.sql`, `0010_habitacion_viva.sql` y `0011_vaho_y_vela.sql`.
   - **Borra todos los datos anteriores** (libros, sesiones, citas…).
   - Conserva vuestras dos cuentas, los nombres, quién es pareja de quién y un color para cada uno.
2. Ya está. Entráis con el mismo email y contraseña.

Limpieza opcional de lo que ya no se usa (no molesta si se queda):

- Storage → borrar los buckets `book-covers` y `quote-photos`.
- Edge Functions → borrar `notify-partner` y `send-reminders`.
- Vault → borrar `greenbook_cron_secret` y `greenbook_webhook_secret`.

### Si es un proyecto nuevo

1. SQL Editor → pega y ejecuta, en orden, todos los archivos de `supabase/migrations/` (del `0001` al `0011`).
2. Abre la app y pulsa **Es mi primera vez: crear una cuenta**. La otra persona hace lo mismo en su móvil.
   - Si en Authentication → Sign In / Providers → Email está activado «Confirm email», cada cuenta tiene que
     confirmar su correo antes de entrar. Para dos personas es más cómodo desactivarlo.
   - Cuando ya tengáis las dos cuentas podéis desactivar «Allow new users to sign up» para que nadie más cree una.
3. Uno de los dos va a **Tú → Leer con alguien → Crear mi invitación** y le envía el enlace o el código al otro,
   que lo abre (o lo escribe en **Tú → Tengo un código**). Quedáis emparejados al momento.

`supabase/seed.sql` sigue valiendo si preferís crear y emparejar las cuentas a mano desde el SQL Editor.

### Al actualizar una instalación que ya funciona

Ejecuta en el SQL Editor solo las migraciones nuevas, en orden (de la `0002` en adelante todas se pueden
repetir sin miedo; la `0001` **no**: borra los datos). La `0008` hace que una nota oculta siga oculta, también
en los avisos, mientras tu pareja no haya puesto su marcapáginas en ese libro. La `0009` es para volver a leer un
libro: una nota oculta que ya encontraste no se vuelve a ocultar al empezarlo otra vez.

La `0010` es para la habitación viva: las cosas entre páginas (con sus fotos), dejar la lumbre, y el tiempo en la
ventana. No borra nada. El orden recomendado es:

1. Haz una copia desde **Tú → Vuestros datos**.
2. Ejecuta `0010_habitacion_viva.sql` en el SQL Editor.
3. Vuelve a desplegar la función `avisar` (ver «Avisos»), para que sepa avisar de la lumbre y de las cosas.
4. Despliega la app.

Si la app se publica antes que la migración no se rompe nada: el cielo y los lomos gastados ya funcionan, y lo
demás aparece cuando la migración esté puesta. Si alguna vez repites la `0004`, la `0008` o la `0009`, ejecuta después la
`0010`: vuelve a dejar `slips_for_me()` como hace falta para las cosas entre páginas.

La `0011` (después de la `0010`) es para escribir en el vaho de la ventana y para que la vela de los dos sepa
cuándo ardieron las dos a la vez. Solo añade columnas. No hace falta volver a desplegar `avisar`. Sin ella, las
estrellas fugaces funcionan y la vela de los dos se calcula de forma aproximada; el vaho aparece cuando esté puesta.

### El tiempo de la ventana

Lo da [Open-Meteo](https://open-meteo.com/), gratis para uso no comercial y sin clave: no hay nada que configurar.
Cada uno elige su ciudad en **Tú → La ventana**. No se usa el GPS. El móvil le manda el nombre que se busca y las
coordenadas de la ciudad redondeadas (unos 10 km), sin cookies; Open-Meteo puede guardar la IP y esas coordenadas
en sus registros hasta 90 días. Sin ciudad elegida no se le pide nada. Sus datos son CC BY 4.0 y se citan al pie
del cielo. Si la app llegara a tener anuncios o suscripciones haría falta su plan de pago.

### Recuperar la contraseña

En la pantalla de entrada está **¿Has olvidado la contraseña?**: Supabase manda un correo con un enlace que
vuelve a la app y pide una contraseña nueva. Para que ese enlace lleve a vuestra app y no a `localhost`:

- Authentication → **URL Configuration** → **Site URL**: la dirección de la app (p. ej. `https://greebook.<cuenta>.workers.dev`).
- En la misma pantalla, **Redirect URLs**: añade esa misma dirección (y `http://localhost:5173` si la probáis en el portátil).

El correo sale con la plantilla «Reset Password» de Authentication → Emails; podéis traducirla si queréis.

### Tiempo real

La app usa un único canal privado por pareja (Broadcast). No hay que publicar ninguna tabla. La migración
crea las políticas sobre `realtime.messages`; no hay nada que activar a mano.

### Avisos (push)

Una sola función, `avisar`. La app la llama con la sesión de quien hace algo; la función comprueba quién es,
lee la fila en el servidor y manda el aviso a su pareja. No hay cron, webhooks ni secretos dentro de SQL.

1. Genera un par de claves **una vez** (si ya teníais avisos, valen las mismas):

   ```bash
   npx web-push generate-vapid-keys
   ```

2. Guarda los secretos de la función (sustituye `<ref>` por el Reference ID del proyecto):

   ```bash
   npx supabase secrets set --project-ref <ref> VAPID_PUBLIC_KEY=<pública> VAPID_PRIVATE_KEY=<privada> VAPID_SUBJECT=mailto:<vuestro email>
   ```

3. Despliega la función. **Sin** `--no-verify-jwt`: tiene que exigir sesión.

   ```bash
   npx supabase functions deploy avisar --project-ref <ref> --use-api
   ```

4. Pon la clave pública en Cloudflare como `VITE_VAPID_PUBLIC_KEY` y vuelve a desplegar la app.
5. En cada móvil: pestaña **Tú** (abajo a la derecha) → **Avisos** → **Avisarme en este móvil**. En iPhone hay que añadir antes
   Greenbook a la pantalla de inicio.

Avisa de cinco cosas: el otro enciende su vela (como mucho una vez cada tres horas), te deja lumbre (sin sonido, y
solo si aún no estás leyendo), deja una nota o una cosa entre páginas (si está escondida, el aviso no lleva su texto;
de una cosa nunca se dice qué es), encuentra algo tuyo, o termina un libro.

> La función no se ha podido ejecutar en el entorno donde se escribió (no había Deno ni un proyecto de
> Supabase). El texto de los avisos sí está cubierto por tests; el envío reutiliza el módulo que ya
> funcionaba en el Greenbook anterior. Probadla una vez tras desplegar.

## 2. Cloudflare

Igual que hasta ahora: el Worker `greebook` sirve la carpeta `dist` (ver `wrangler.jsonc`).

- **Build command:** `npm run build`
- **Variables de entorno del build** (Settings → Build → Variables):

  | Variable | Valor |
  | --- | --- |
  | `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
  | `VITE_SUPABASE_ANON_KEY` | la clave `anon` del proyecto |
  | `VITE_GOOGLE_BOOKS_KEY` | opcional; sin ella la búsqueda funciona con menos cuota |
  | `VITE_VAPID_PUBLIC_KEY` | la clave pública de los avisos (ver abajo) |

A mano, desde el portátil: `npm run build && npx wrangler deploy`.

> Sin `VITE_SUPABASE_URL` la app arranca en **modo ensayo**: un servidor de mentira dentro del navegador,
> para probarla (`npm run dev`) sin tocar nada real. Si en producción veis «Modo ensayo», falta esa variable.

## 3. Comprobar

- `npm test` · lógica (notas ocultas, noches, estantería, sincronización).
- `npm run test:sql` · levanta un Postgres temporal y comprueba que una tercera cuenta no ve nada y que un
  papel doblado no suelta su texto. Necesita Postgres instalado en la máquina; no toca Supabase.
- `npm run lint` · `npm run build`.

**Datos de prueba** (solo en un proyecto de pruebas, nunca en el de verdad: borra todo lo que haya):
`supabase/demo.sql` (ya lleva los emails de Laura y Javier). Pégalo en el SQL Editor y ejecútalo; después, en cada móvil,
avatar → Salir y volver a entrar. La cabecera del archivo dice qué caso de la app prueba cada libro.
