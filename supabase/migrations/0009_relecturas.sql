-- Greenbook · volver a leer un libro.
--
-- Releer un libro terminado pone un marcapáginas nuevo (otra fila en `readings` de la misma persona y el mismo
-- libro) y deja la lectura terminada como estaba: con su fecha, sus estrellas y sus veladas. Nada en el esquema
-- impedía tener varias; lo que cambia es la regla de las notas ocultas, que miraba solo el marcapáginas tocado
-- más recientemente: al empezar a releer, las notas ya encontradas se habrían vuelto a ocultar.
--
-- Ahora una nota oculta sigue oculta solo si NINGUNA de tus lecturas de ese libro la ha alcanzado (ni la ha
-- cerrado o dejado). Una nota encontrada una vez queda encontrada. La misma regla vive en src/lib/lock.ts.
-- slips_for_me(), open_slip() y slip_locked_for() llaman a esta, así que basta con redefinirla;
-- `create or replace` conserva sus permisos. Se puede ejecutar más de una vez.
begin;

create or replace function public.slip_locked(s public.slips, viewer uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select s.user_id <> viewer and s.hidden and s.at is not null
    and not exists (
      select 1 from readings r
      where r.user_id = viewer and r.book_id = s.book_id and r.deleted_at is null
        and (r.status not in ('pendiente', 'leyendo') or round(r.position::numeric / r.total, 5) >= s.at))
$$;

commit;
