-- Greenbook · el vaho de la ventana y la vela de los dos.
--
-- Solo añade columnas: no borra ni cambia nada de lo que ya hay. Se puede ejecutar más de una vez. Va después de
-- la 0010. La app anterior la ignora, y la app nueva no manda nada de esto hasta ver que las columnas existen.
begin;

alter table public.profiles
  -- Lo que he escrito en el cristal: {marks: [{at, points}]}. Solo se ve esa noche (cambia a las 4, lo calcula el móvil).
  add column if not exists glass jsonb,
  -- Los tramos que lleva ardiendo la vela de ahora, sin las pausas: {from, done: [[inicio, fin]]}, en segundos.
  add column if not exists candle_spans jsonb;

alter table public.profiles drop constraint if exists profiles_glass_check;
alter table public.profiles add constraint profiles_glass_check
  check (glass is null or (jsonb_typeof(glass) = 'object' and length(glass::text) <= 24000));

alter table public.profiles drop constraint if exists profiles_candle_spans_check;
alter table public.profiles add constraint profiles_candle_spans_check
  check (candle_spans is null or (jsonb_typeof(candle_spans) = 'object' and length(candle_spans::text) <= 4000));

-- Cuándo ardió de verdad la vela en una velada: [[inicio, fin]], en segundos. Vacío si se apuntó sin vela; sin
-- valor en las de antes, que se calculan de forma aproximada. De aquí salen los ratos leyendo a la vez.
alter table public.sessions add column if not exists lit jsonb;
alter table public.sessions drop constraint if exists sessions_lit_check;
alter table public.sessions add constraint sessions_lit_check
  check (lit is null or (jsonb_typeof(lit) = 'array' and length(lit::text) <= 3000));

commit;
