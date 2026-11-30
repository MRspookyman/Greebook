-- Greenbook · una nota oculta espera también a quien aún no tiene el libro.
--
-- Hasta ahora, si quien mira no tenía marcapáginas en ese libro, la nota oculta se leía entera (y viajaba en
-- el aviso). Ahora sigue oculta hasta que ponga su marcapáginas y llegue a esa página, lo cierre o lo deje.
-- La misma regla vive en src/lib/lock.ts. Se puede ejecutar más de una vez.
--
-- slips_for_me(), open_slip() y slip_locked_for() (la que usa la función de avisos) llaman a esta, así que
-- basta con redefinirla; `create or replace` conserva sus permisos.
begin;

create or replace function public.slip_locked(s public.slips, viewer uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select s.user_id <> viewer and s.hidden and s.at is not null
    and coalesce((
      select r.status in ('pendiente', 'leyendo') and round(r.position::numeric / r.total, 5) < s.at
      from readings r
      where r.user_id = viewer and r.book_id = s.book_id and r.deleted_at is null
      order by r.updated_at desc limit 1), true)
$$;

commit;
