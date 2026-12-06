-- Corre en el SQL Editor de Supabase, de una sola vez.
-- Dos cambios pedidos por Flor (2026-12-06), para la tanda de 9 features.

-- 1) Canal de origen del pedido: "web" (checkout de carrito.html, vía
--    api/orders.js) o "manual" (cargado a mano en gestion.html -- Vender,
--    que en la práctica son ventas por WhatsApp/en persona). Default
--    "manual" porque TODOS los pedidos históricos (incluidos los migrados
--    del Excel, muy anteriores al checkout web) son correctamente eso --
--    api/orders.js es el único lugar que de ahora en más manda "web"
--    explícito al crear un pedido.
alter table "004_pedidos" add column if not exists canal text not null default 'manual';

-- 2) La vista de pedidos con saldo lista columnas explícitas (no select *),
--    así que hay que agregarle "canal" a mano -- mismo criterio que "notas"
--    en la migración 09 (Postgres sólo deja agregar columnas al FINAL de la
--    lista con "create or replace view").
create or replace view "104_pedidos_con_saldo" as
select
  p.id, p.numero, p.colegio, p.cliente_id, p.forma_pago, p.cargo_envio,
  p.descuento, p.envio, p.estado_envio, p.estado_pago, p.vendedor_id, p.created_at,
  coalesce(items.cant, 0) as cant,
  coalesce(items.monto, 0) as monto,
  coalesce(items.monto, 0) + p.cargo_envio - p.descuento as total_venta,
  coalesce(pagos.monto_pagado, 0) as monto_pagado,
  (coalesce(items.monto, 0) + p.cargo_envio - p.descuento) - coalesce(pagos.monto_pagado, 0) as saldo,
  p.notas,
  p.canal
from "004_pedidos" p
left join (
  select pedido_id, sum(cantidad) as cant, sum(cantidad * precio_unitario) as monto
  from "005_ordenes" group by pedido_id
) items on items.pedido_id = p.id
left join (
  select pedido_id, sum(monto) as monto_pagado
  from "006_pagos" group by pedido_id
) pagos on pagos.pedido_id = p.id;

-- 3) Tabla de configuración de un solo renglón, para valores editables desde
--    gestion.html que no tienen tabla propia (por ahora sólo el objetivo
--    mensual de prendas vendidas, tab "Objetivos"). Se agrandará con más
--    columnas si hace falta -- no una fila por clave/valor, para no
--    complicar RLS/lectura por ahora con un solo valor.
create table if not exists "016_config" (
  id int primary key default 1,
  objetivo_mensual_prendas int not null default 0,
  constraint "016_config_single_row" check (id = 1)
);
insert into "016_config" (id) values (1) on conflict (id) do nothing;

alter table "016_config" enable row level security;

drop policy if exists "app_full_access" on "016_config";
create policy "app_full_access" on "016_config" for all to authenticated
  using (exists (select 1 from "012_profiles" where id = auth.uid()))
  with check (exists (select 1 from "012_profiles" where id = auth.uid()));
