-- Corre en el SQL Editor de Supabase, de una sola vez.
-- Reemplaza el objetivo mensual unico (016_config.objetivo_mensual_prendas,
-- migracion 14) por una tabla con un objetivo editable POR MES -- a pedido
-- de Flor (2026-12-06): "quiero tener una tabla e ir poniendo los objetivos
-- de cada mes, que arranque en junio 2026 y siga hasta diciembre 2027".

create table if not exists "017_objetivos_mensuales" (
  mes text primary key check (mes ~ '^\d{4}-\d{2}$'),
  objetivo_prendas int not null default 0
);

alter table "017_objetivos_mensuales" enable row level security;

drop policy if exists "app_full_access" on "017_objetivos_mensuales";
create policy "app_full_access" on "017_objetivos_mensuales" for all to authenticated
  using (exists (select 1 from "012_profiles" where id = auth.uid()))
  with check (exists (select 1 from "012_profiles" where id = auth.uid()));

-- Precarga las filas de junio 2026 a diciembre 2027 (19 meses) en 0, para
-- que la tabla de gestion.html siempre muestre el rango completo sin
-- depender de que gestion.html haya guardado algo todavia.
insert into "017_objetivos_mensuales" (mes, objetivo_prendas)
select to_char(d, 'YYYY-MM'), 0
from generate_series('2026-06-01'::date, '2027-12-01'::date, interval '1 month') d
on conflict (mes) do nothing;

-- 016_config.objetivo_mensual_prendas (migracion 14) queda sin uso desde
-- este cambio -- gestion.html ya no lo lee ni lo escribe. No se borra la
-- columna/tabla por las dudas, pero no hace falta mantenerla.
