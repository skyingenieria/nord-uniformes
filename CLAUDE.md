# CLAUDE.md — Nord Uniformes Web

## Qué es este proyecto

Sitio web de **Nord Uniformes** (uniformes escolares Wellspring Pilar, Argentina).  
Dominio: `norduniformes.com.ar`  
Repo: `github.com/skyingenieria/nord-uniformes` (público)  
Deploy: **Vercel** — auto-deploy al pushear a `main`.

Desarrolladores: Fede (alonsofede93@gmail.com) y su novia (Flor).

---

## Arquitectura

### Frontend
- `wellspring.html` — catálogo de productos Wellspring (página principal). Habla
  directo con Supabase desde el browser (anon key pública, seguridad vía RLS).
- `carrito.html` — carrito de compras con checkout. Ídem: pedido/cliente se
  crean en Supabase vía `api/orders.js`/`api/cliente/check-or-create.js`
  (`backend:"supabase"`), no en Sheets.
- `gestion.html` — la web app de gestión (Flor/Fede), en `/gestion`. Ver
  sección propia más abajo.
- `tools/qr-folletos.html` — generador de QRs con UTM tracking para folletos

**`_archive/`** — páginas y funciones viejas, retiradas del cutover a
Supabase del 2026-09-27 (ver "Datos" abajo). Excluidas del deploy vía
`.vercelignore` (no responden en la web), pero se dejan en el repo completas
por si algún día hay que volver atrás:
- `_archive/wellspring-sheets.html`, `_archive/carrito-sheets.html` — las
  versiones Sheets de `wellspring.html`/`carrito.html`, previas al cutover.
- `_archive/erp.html` + `_archive/sw-erp.js` — la app de gestión vieja
  (mobile-first, Sheets, token `ADMIN_PASSWORD`), reemplazada por
  `gestion.html`.
- `_archive/api-admin/` — `orders.js`/`auth.js`, el backend del panel
  `/admin` (ya había sido retirado del frontend antes; esto archiva lo que
  quedaba). Su reporte de tráfico GA4 se portó a `gestion.html` (acción
  `ga4-metrics` de `api/erp.js`) antes de archivar.

### Backend (Vercel Serverless — `api/`)
- `api/products.js` — lee productos desde Google Sheets ERP (sin uso desde
  el cutover — lo sigue teniendo `_archive/wellspring-sheets.html` como red
  de seguridad, nada en producción lo llama)
- `api/nave/` — integración con pasarela de pago Nave (tarjeta débito/crédito)
  - `_auth.js` (helper, no ruta) — token cacheado
  - `create-payment.js` — crea la sesión de pago
  - `warmup.js` — pre-calienta el token al seleccionar tarjeta
  - `webhook.js` — recibe confirmación de pago (rama Supabase y rama Sheets,
    según si `orderId` es un uuid o un "YY-NN")
- `api/mail/send-order-notification.js` — notificación por email al confirmar pedido
- `api/erp.js` — router único para `gestion.html` (Supabase Auth): facturar
  por ARCA, subir PDF a Drive, tráfico GA4. También conserva, sin uso, las
  acciones viejas de Sheets/token legacy que usaba `/erp` (ver comentario al
  principio del archivo) — quedan de red de seguridad, no de borrar.
- `api/arca.js` + `api/arca/_client.js` — facturación AFIP/ARCA (Factura C, Monotributo)
- `api/pedidos/` — gestión de pedidos desde el carrito (Sheets, sin uso desde el cutover)
- `api/_supabase.js` — cliente Supabase compartido (service_role key) para
  las funciones serverless de arriba.

⚠️ **Vercel Hobby = máximo 12 serverless functions.** El proyecto está al límite. Agregar un endpoint nuevo puede romper el deploy. Si necesitás agregar lógica, consolidar en endpoints existentes o usar helpers con `_` al inicio del nombre (no cuentan como ruta).

### Datos — 100% Supabase en la web desde el cutover del 2026-09-27. Sheets queda de respaldo/histórico, no se lee más en producción

**Plan en 4 etapas (definido por Flor el 2026-09-26) — estado actual:**
1. **Migración de base de datos** Sheets → Supabase — **completa**.
2. Web app **desktop** de gestión (`gestion.html`, Supabase Auth con roles
   `admin`/`vendedor`) — **completa y es la única app de gestión** (`/erp` y
   `/admin` quedaron archivados, ver `_archive/` arriba).
3. Web app **mobile** — mismo código que `gestion.html` (responsive, ya
   muestra un subconjunto de tabs en pantallas chicas). Se sigue afinando
   sobre la marcha, no es una app aparte.
4. **Cutover del sitio público** (`wellspring.html`/`carrito.html`) a
   Supabase — **completo el 2026-09-27**. `wellspring.html`/`carrito.html`
   pasaron a ser lo que antes era `wellspringbeta.html`/`carrito-beta.html`
   (fases A y B de esta etapa); las versiones Sheets quedaron en `_archive/`.

Todo el sitio (catálogo, carrito, checkout, `/gestion`) lee y escribe en
Supabase. Las rutas/funciones que dependían de Sheets (`api/products.js`,
`api/pedidos/`, y la rama Sheets de `api/orders.js`/`api/cliente/check-or-create.js`/
`api/nave/webhook.js`) se dejaron intactas sin borrar, como red de seguridad
para poder volver atrás — pero nada en producción las llama ya.

**Proyecto Supabase:** `https://piaagjddrrcbijienvll.supabase.co`, región
`sa-east-1`. `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` **ya están cargadas
en Vercel** (necesarias para que `api/orders.js`, `api/cliente/check-or-create.js`,
`api/nave/webhook.js` y `api/_supabase.js` funcionen). La password de
Postgres sigue sólo en `.env.local` local de cada uno (no en el repo, no
hace falta en Vercel — nada usa conexión directa a Postgres, ver abajo).

⚠️ **La conexión directa a Postgres (puerto 5432/6543, `DATABASE_URL`) NO
funciona desde una sesión de Claude Code en la nube**: el entorno solo
permite salida por HTTPS (443), cualquier TCP directo a Postgres da timeout
aunque el host resuelva bien y la password sea correcta. Confirmado
probando tanto la conexión directa (`db.<ref>.supabase.co`, que además solo
tiene IPv6, otro problema aparte) como el connection pooler
(`aws-0-sa-east-1.pooler.supabase.com:6543`, IPv4, igual da timeout). No
perder tiempo reintentando esto — para DDL/SQL hay que seguir usando el SQL
Editor de Supabase (ver más abajo cómo hacerlo confiable); para datos, la
API REST (`supabase-js` o `SUPABASE_URL/rest/v1/...` con `requests`) anda
perfecto y es lo que se usó para toda la carga real.

#### Esquema final (después del rediseño del 2026-09-26)

Numeración pedida por Flor: **001-0xx = tablas madre** (fuente de verdad,
de más a menos importante), **101+ = vistas calculadas** (nunca se editan a
mano, se recalculan solas). Nombres con prefijo numérico requieren comillas
dobles en SQL crudo (`"002_talles"`) — pero **no** en `supabase-js`
(`.from("002_talles")` funciona directo, sin comillas raras).

| # | Tabla/vista | Reemplaza | Notas |
|---|---|---|---|
| 001 | `001_prendas` | Listado de Prendas | nombre, descripción, género, categorías, fotos |
| 002 | `002_talles` | Stock (columnas de identidad) | **solo identidad**: `product_id`, `talle`, `sku`. Sin stock/costo/precio — eso es histórico ahora |
| 003 | `003_clientes` | Clientes | |
| 004 | `004_pedidos` | Pedidos (cabecera) | |
| 005 | `005_ordenes` | Ordenes (detalle vendido) | ex `pedido_items`. Columna `talle_id` (ex `product_variant_id`). `precio_unitario`/`costo_unitario` son **snapshot congelado al momento de vender**, no cambian aunque después cambie el precio vigente |
| 006 | `006_pagos` | Pedidos (cobros) | soporta pagos parciales (varias filas por pedido) |
| 007 | `007_facturas` | Facturas | Factura C / ARCA |
| 008 | `008_proveedores` | *(texto libre en Compras)* | 5 proveedores reales cargados |
| 009 | `009_compras` | Compras | `talle_id` nullable + `sku_original` para compras viejas de talles ya discontinuados (5 casos reales) |
| 010 | `010_precios` | Lista de precios (columnas por fecha) | **histórico append-only**: una fila por cambio de precio, `vigente_desde`. Nunca se hace UPDATE |
| 011 | `011_costos_reposicion` | Costo Reposición (columnas por fecha) | mismo criterio: histórico append-only |
| 012 | `012_profiles` | *(no existía)* | rol `admin`/`vendedor` por usuario de Supabase Auth |
| 013 | `013_gastos` | *(un Sheet aparte)* | gastos operativos: logística, bolsas/packaging, software, impuestos, etc. `categoria` es texto libre (con sugerencias en un datalist), no enum. Migración corrida, histórico del Excel ya cargado (10 filas, 2026-09-27) |
| 014 | `014_dolar_blue` | *(no existía)* | cotización diaria del dólar blue (`compra`/`venta`/`promedio` generado), para convertir ventas/ganancia a USD en el Dashboard. Histórico desde 2026-06-08 vía `api.argentinadatos.com` (112 días cargados); `gestion.html` la mantiene al día sola (sin cron) cada vez que se abre el Dashboard |
| 015 | `015_egresos` | *(un Sheet aparte)* | registro auxiliar de pagos/aportes extraordinarios (plata que pone Flor o Fede) — standalone a propósito, sin FK a ninguna otra tabla ni participación en las vistas 101-104. 8 filas del Excel ya cargadas |
| 016 | `016_config` | *(no existía)* | **sin uso** desde el 2026-12-06 (ver 017 abajo) — fila única con `objetivo_mensual_prendas`, reemplazada por un objetivo por mes. No se borró, por las dudas |
| 017 | `017_objetivos_mensuales` | *(no existía)* | objetivo de prendas vendidas por mes (`mes` 'YYYY-MM' + `objetivo_prendas`), tab Objetivos. Precargada jun 2026 - dic 2027 en 0 |
| — | `codigos_descuento` | Codigos | **eliminada** (no se usa) — pendiente confirmar que el `DROP TABLE` corrió, ver abajo |
| 101 | `101_stock_actual` | Stock (columna "Stock actual") | `= Σ 009_compras.cantidad − Σ 005_ordenes.cantidad`, por talle. Se recalcula solo, nunca se escribe a mano |
| 102 | `102_precio_vigente` | — | última fila de `010_precios` con `vigente_desde <= hoy`, por talle |
| 103 | `103_costo_vigente` | — | ídem para `011_costos_reposicion` |
| 104 | `104_pedidos_con_saldo` | Pedidos (saldo) | total/saldo por pedido, join de ordenes+pagos |

**Cómo funciona el modelo (explicado a Flor el 2026-09-26, para referencia
al construir la Etapa 2):**
- **Precio de venta nuevo:** la app consulta `102_precio_vigente` para el
  talle. Cuando cambia un precio, se **inserta una fila nueva** en
  `010_precios` con la fecha desde la que aplica — nunca se pisa la
  anterior. Mismo criterio para costo en `011_costos_reposicion`.
- **Al vender:** se copia (snapshot) el precio/costo vigente en ese momento
  a `005_ordenes.precio_unitario`/`costo_unitario`. Por eso una venta vieja
  nunca cambia de precio aunque después suba la lista — y la ganancia de
  cualquier pedido, viejo o nuevo, siempre es
  `precio_unitario - costo_unitario` sin depender de nada externo.
- **Stock:** no existe un contador que se descuente. `101_stock_actual` es
  pura resta (compras − ventas). Vender = insertar en `ordenes` → el stock
  baja solo en la vista. Comprarle a un proveedor = insertar en `compras` →
  sube solo. No hay forma de que se desincronice.

**Cómo se hizo el SQL Editor de Supabase confiable** (venía fallando
mucho con pastes grandes, a veces sin marcar error — ver commits del
2026-09-26 para el detalle completo si hace falta):
1. Nada de caracteres Unicode raros en comentarios (`──`, `→`) — se
   corrompen al pegar. Solo ASCII plano.
2. Scripts chicos (menos de ~150-200 líneas) corren bien casi siempre;
   los de carga masiva de datos (400+ líneas) no persistían de forma
   confiable sin avisar error — para eso mejor cargar por API (ver abajo).
3. Si una sola sentencia de un script por lo demás exitoso no corre
   (pasó con el `DROP TABLE codigos_descuento` del rediseño), simplemente
   pedirle que la corra sola.

**Estado: ETAPA 1 COMPLETA** (2026-09-26), datos reales cargados y
verificados contra el Excel (`ERP_Nord.xlsx` que pasó Flor) en varios
puntos (conteos, `104_pedidos_con_saldo` vs "Total Venta" del Sheet,
`101_stock_actual` vs "Stock actual" del Sheet — todo matchea exacto).
Conteos finales: 24 prendas, 215 talles, 34 clientes, 34 pedidos, 78
órdenes, 34 pagos, 10 facturas, 5 proveedores, 250 compras (245 linkeadas
a un talle, 5 de talles discontinuados), 430 filas de precio histórico
(2 fechas × 215 talles), 456 de costo histórico.

**Pendiente confirmar al retomar:** correr `drop table if exists
codigos_descuento;` en el SQL Editor — quedó pendiente al cierre de esta
sesión (todo lo demás del rediseño sí corrió y se verificó bien).

**Notas de calidad de datos heredadas del Excel** (no bloqueantes, prolijar
desde la web app nueva cuando haya tiempo):
- Varios emails de clientes son placeholders/basura ("noaplica", "nose",
  nombres sin "@dominio"). Se cargaron tal cual salvo los vacíos obvios
  (quedan NULL). `003_clientes.email` es nullable y sin `unique` a propósito
  por esto.
- 5 pedidos "Pedido Inexistente" del Sheet original (basura de prueba, sin
  cliente ni órdenes reales) se excluyeron a propósito de la migración.
- 5 SKUs de `009_compras` no tienen `talle_id` (talles ya discontinuados
  del catálogo actual) — quedan con `sku_original` como referencia.

**Archivos relevantes:**
- `supabase/schema.sql`, `supabase/schema_pedidos.sql` — schema original
  (etapa 1, superado por el rediseño de `05_rediseno_ddl.sql`, se mantienen
  como historia).
- `supabase/data/05_rediseno_ddl.sql` — el rediseño completo (numeración,
  históricos, proveedores/compras). Ya corrido salvo el DROP pendiente.
- `supabase/data/01_catalogo.sql` .. `04_facturas.sql` — carga inicial de
  datos reales (ya aplicada, vía API).
- `scripts/migrate-catalogo-to-supabase.js` — quedó desactualizado tras el
  rediseño (apunta a `products`/`product_variants` con columnas de stock
  que ya no existen ahí). Revisar/reescribir antes de volver a usarlo.

**Decisiones ya tomadas sobre `gestion.html`:**
- Una sola app responsive (no dos apps separadas): mismo código, mismo
  login, pero en pantallas chicas se muestra un subconjunto de funciones
  (pensado para vendedores usando el celular: venta rápida, pedidos,
  cobros, facturas). El escritorio muestra todo (+ inventario, clientes,
  proveedores/compras, dashboard, gestión de catálogo).
- Login individual por persona vía **Supabase Auth** (ya no existe
  ADMIN_PASSWORD — quedó sólo en el código archivado de `_archive/`), con
  rol `admin` o `vendedor` por usuario (tabla `012_profiles`). Permite saber
  quién hizo cada venta/cobro y, a futuro, limitar acciones por rol.
- Habla directo con Supabase (Supabase Auth + RLS, anon key pública) para
  casi todo — reduce la dependencia de funciones serverless en Vercel, que
  ayuda con el límite de 12 funciones del plan Hobby mencionado arriba.
  `api/erp.js` sólo entra para lo que necesita credenciales que no pueden
  viajar al browser: ARCA, Drive, Google Analytics.

**Tipografía:** toda `gestion.html` (mobile y desktop) usa **Inter** (Google
Fonts, `<link>` en el `<head>`) como fuente principal, con el viejo stack de
system-fonts como fallback — a pedido de Flor, para imitar la estética de
Shopify POS de forma consistente entre plataformas (antes dependía de la
fuente del sistema de cada dispositivo).

**Estado de `gestion.html`:** vive en `https://www.norduniformes.com.ar/gestion`
(rewrite en `vercel.json`, **sin subdominio propio** — decisión de Flor,
2026-09-27). Tabs: Inicio (Dashboard en desktop: ventas/ganancia/margen%, año
calendario, tabla mensual de prendas vendidas + monto/ganancia en USD al
dólar blue del día de cada operación, valorización de stock a costo de
reposición y a precio de lista, y tráfico del sitio vía GA4 con carga bajo
demanda — en mobile es la Home de tarjetas, ver abajo), Stock (lista sólo la
prenda; tocarla muestra el detalle por talle), Ventas (ex "Vender"), Pedidos
(con alta/baja de prendas al editar un pedido ya creado), Órdenes (detalle
línea por línea de lo vendido, editable tipo Excel: talle, cantidad,
descuento%), Clientes, Proveedores, Compras (editable tipo Excel, todas las
celdas), Precios y costos (editable tipo Excel), Gastos (alta de gastos
operativos: logística, packaging, software, impuestos, etc — tabla
`013_gastos`; en **desktop** la lista es una tabla editable tipo Excel, en
**mobile** es una lista de sólo lectura y tocar una fila abre una hoja para
editarla o borrarla — rediseño 2026-09-28, la tabla completa se veía mal en
pantalla chica), Egresos (alta y edición tipo Excel de pagos/aportes
extraordinarios de Flor/Fede — tabla `015_egresos`, standalone, no se
relaciona con nada más), Contabilidad (con botón "Subir a Drive" por
factura), Catálogo (alta y edición de prendas/talles — nombre, género,
categorías, descripción, fotos y talles, ver detalle más abajo), Objetivos
(progreso vs. objetivo mensual de prendas, 2026-12-06), Finanzas (cashflow
mensual, 2026-12-06), Configuración (menú a Proveedores/Egresos, que ya no
tienen botón propio, 2026-12-06).

- **Exportar a Excel** (2026-11-10, a pedido de Flor como respaldo "por si
  las dudas"): botón "⬇️ Excel" en el header de las 10 tablas principales
  (Stock, Pedidos, Órdenes, Clientes, Proveedores, Compras, Precios y
  costos, Contabilidad/Facturas, Gastos, Egresos) que descarga un `.xlsx`
  real con los datos ya cargados en memoria (`DATA.*`, sin refetch).
  100% client-side con **SheetJS**, vendorizado como `xlsx.full.min.js` en
  la raíz del repo (mismo criterio que `html2pdf.bundle.min.js`/
  `jspdf.umd.min.js`/`qrcode.js` — evita sumar una función serverless más,
  ver el límite de 12 de Vercel Hobby arriba) y cargado con
  `<script src="/xlsx.full.min.js" defer>` en el `<head>`. Helper genérico
  `exportExcel(filename, sheetName, rows)` + una función `export*Excel()`
  por tabla (arman el array de filas desde `DATA.*` con columnas en
  español) + `exportBtnHtml(fn,label)` para el botón. Si `DATA.*` está
  vacío muestra un toast ("No hay datos para exportar") en vez de generar
  un Excel vacío.

- **Compras — color de estado** (2026-12-06, a pedido de Flor): el
  `<select>` de Estado (Pedido/Señado/Entregado/Falta Bordado) tenía
  fondo blanco siempre, sin distinguir de un vistazo en qué está cada
  compra. Ahora tiene fondo de color tipo chip (`coEstadoClass()`): rojo
  = Pedido (nada hecho todavía), amarillo = Señado/Falta Bordado (en
  curso), verde = Entregado. El color se recalcula también al cambiar el
  valor (`coChangeEstado` recibe el `<select>` y le actualiza la clase),
  no sólo al cargar la fila.
- **Compras — total de lo filtrado** (2026-12-07, a pedido de Flor: "para
  hacer cuentas rápidas"): la tabla de detalle tiene un `<tfoot>` con la
  suma de Cantidad y Subtotal de las filas que están visibles en ese
  momento (después del buscador y los filtros de N° Compra/Proveedor/
  Prenda) — no de toda la tabla. Se recalcula en cada `draw()`, igual que
  el resto del filtrado.

- **Home de mobile + bottom bar** (rediseño 2026-09-28, estilo Shopify POS —
  ver "Vender — arquitectura" abajo para el antecedente): en pantallas
  chicas la pestaña "Inicio" dejó de mostrar el Dashboard y ahora es una
  Home con 6 tarjetas de acceso directo (grilla `.vm-tile`, sin fetch):
  Agregar cliente, Agregar venta (entra directo a buscar en Ventas),
  Registrar gasto, Ver stock, Ver métricas (el Dashboard de siempre, ahora
  vive en la pestaña `metricas` — misma función `viewInicio(v,force,
  forceDashboard)` con el flag en `true`) y Ver pedidos. La bottom bar de
  mobile bajó de 5 a 4 accesos directos: **Inicio, Clientes, Ventas,
  Gastos** — Stock, Pedidos y el Dashboard se sacaron de la bottom bar (se
  llega por las tarjetas de la Home) y Clientes se sumó (antes era
  `desk-only`, ahora tiene su propia lista mobile tipo Gastos: filas
  `.vm-row`, tocar una abre `openEditarCliente`). El orden de la bottom bar
  se resuelve con `order` en CSS bajo `@media (max-width:899px)` — el
  `<button>` de Clientes no se movió en el DOM para no alterar el orden del
  sidebar de escritorio (que no cambió: sigue mostrando todas las pestañas,
  Dashboard incluido bajo "Inicio").
- **Mobile con acceso a todas las pestañas** (2026-12-06, a pedido de Flor:
  "necesito que la version mobile tenga todas las funciones la version
  web" — hasta acá, Órdenes/Proveedores/Compras/Precios y costos/
  Contabilidad/Egresos/Catálogo eran `desk-only` y no había ninguna forma
  de llegar a ellas desde el celular, sólo Stock/Pedidos/Gastos/Dashboard
  tenían tarjeta en la Home): `viewInicioHome` (ver arriba) ahora tiene una
  segunda sección "Más" con 7 tarjetas más (Órdenes, Proveedores, Compras,
  Precios y costos, Contabilidad, Egresos, Catálogo — `go('ordenes')`
  etc.), así que las 13 pestañas de la app quedan a un toque desde Inicio.
  La bottom bar (4 accesos) y el sidebar de escritorio no cambiaron — esto
  es sólo la Home. De las pestañas nuevas, **Egresos** es la única que no
  renderizaba bien en pantalla chica (la tabla editable de 9 columnas, sin
  rama mobile) — se le dio el mismo tratamiento que Gastos ya tenía
  (desktop: tabla editable tipo Excel; mobile: lista de sólo lectura
  `.vm-row` con `egRowHtmlMobile`, tocar una fila abre `egOpenDetail` con
  todos los campos). Las demás (Órdenes, Proveedores, Compras, Precios,
  Contabilidad) ya usaban `.pr-table`/`.table-wrap` (scroll horizontal) o
  listas simples, que ya andaban en mobile desde antes — no necesitaron
  cambios de layout, sólo quedar alcanzables.
- **Stock** (rediseño 2026-11-10, a pedido de Flor: "que se vea tipo tabla
  filtrable por prenda, por talle y por cantidad" — reemplaza el rediseño
  2026-09-28 de lista de prendas + detalle por variante al tocar, que
  obligaba a entrar a cada prenda para ver el stock por talle): ahora es
  una tabla tipo Excel (`.pr-table`/`.table-wrap`, mismo componente que
  Precios y costos) con **una fila por talle** (no por prenda), columnas
  Prenda/Talle/SKU/Cantidad, encabezados clickeables para ordenar
  (`drawStock`, `window._stkSort`). Tres filtros arriba: buscador de texto
  por prenda (`#stk-q`, igual que antes), un `<select>` de talle con las
  opciones armadas dinámicamente desde `DATA.catalogo` (`#stk-talle`), y un
  `<select>` de cantidad (`#stk-cant`: Sin stock/Stock bajo 1-3/Con stock
  4+ — mismos umbrales que `talleClass()`, para no inventar una escala
  nueva). Sólo lectura (no se edita desde acá, para eso sigue Configuración/
  Precios) — `openPrendaStock` (el sheet de detalle por prenda) se borró,
  ya no hace falta.
  **Ajuste 2026-12-06** (a pedido de Flor: "quiero poder filtrar con más
  de un elemento como lo hacen las tablas de Excel y Gsheets"): los
  filtros de Talle y Cantidad dejaron de ser un `<select>` de una sola
  opción — ahora son botones (`openStkTalleFilter`/`openStkCantFilter`)
  que abren una lista de checkboxes en un `openCenterSheet` (marcar varios
  a la vez, igual que el filtro de columna de Excel/Sheets; sin nada
  marcado = sin filtrar esa columna). Estado en `window._stkTalleSel`/
  `window._stkCantSel` (`Set`, vacío = todos), con un badge "(N)" en el
  botón cuando hay algo marcado (`stkUpdateFilterBadges`). `mfCheckAll` es
  el helper genérico de "marcar/desmarcar todos" de la lista, reusable si
  se agrega otro filtro multi-selección más adelante.
  **Ajuste 2026-12-06 (2):** se agrega un tercer filtro igual, por Prenda
  (`openStkPrendaFilter`/`window._stkPrendaSel`) — queda junto al buscador
  de texto (`#stk-q`) que ya existía, no lo reemplaza: se puede escribir Y
  marcar prendas puntuales a la vez (AND entre los dos).

- **Compras — filtros multi-selección** (2026-12-06, mismo patrón que
  Stock arriba, reusando `mfCheckAll`/`.mf-list`/`openCenterSheet`): además
  del buscador de texto (`#co-q`, busca prenda o proveedor), se agregan
  tres botones de filtro — **N° Compra** (`openCoNumeroFilter`/
  `window._coNumeroSel`, ordenado por `coNumeroKey` descendente), **Proveedor**
  (`openCoProveedorFilter`/`window._coProveedorSel`, con un valor
  "Sin especificar" para las compras sin `proveedor_id`) y **Prenda**
  (`openCoPrendaFilter`/`window._coPrendaSel`, usa `prenda||sku_original`
  para que las 5 compras viejas de talles discontinuados también se
  puedan filtrar). Como `draw()` vive adentro de un closure de
  `viewCompras` (a diferencia de Stock, que tiene `drawStock()` global),
  las funciones `coApply*Filter()` lo redibujan vía `window._coRedraw`
  (se asigna `window._coRedraw=draw` al armar la vista).

- **Filtros multi-selección en el resto de las tablas del ERP** (2026-12-06,
  a pedido de Flor: "necesito que este tipo de filtro lo repliques en
  todas las tablas que haya en el erp"): Stock y Compras (arriba) ya tenían
  el patrón escrito a mano, un par `openXxxFilter()`/`xxxApplyFilter()` por
  columna — para el resto se generalizó en dos funciones genéricas en vez
  de seguir escribiendo pares casi idénticos:
  - `openMultiFilter(selKey, listId, title, options, onApply)` — abre el
    `openCenterSheet` con la lista de checkboxes (reusa `mfCheckAll`), y
    guarda `onApply` en `window._mfOnApply`.
  - `mfApply(selKey, listId)` — lee los tildados, los guarda en
    `window[selKey]` (un `Set`), cierra la hoja y llama a
    `window._mfOnApply`.
  - `mfUpdateBadges(filters)` — toma `[[idPrefix, selKey], ...]` y llena el
    badge "(N)" de cada botón.

  **Fix 2026-12-06** (Flor: "en las ordenes [...] apreto aplicar filtro y
  no hace nada"): el botón "Aplicar filtro" de `openMultiFilter` tenía el
  `onclick` entre comillas dobles (`onclick="mfApply(...)"`) mientras que
  adentro `JSON.stringify(selKey)`/`JSON.stringify(listId)` **también**
  generan comillas dobles -- el HTML quedaba roto (el atributo se cortaba
  en el primer `"` de adentro) y el botón no ejecutaba nada al tocarlo, en
  **todos** los filtros armados con `openMultiFilter` (no sólo Prenda en
  Órdenes -- Pedidos, Precios, Contabilidad, Gastos, Egresos, Catálogo
  también lo tenían, sólo que Flor lo notó primero ahí). Se cambió a
  comillas simples por fuera (`onclick='mfApply(...)'`), mismo criterio
  que ya se usaba en otros `onclick` del archivo que pasan JSON.stringify
  (ej. `openEditarTalle`). Verificado con un click real sobre el botón
  (no llamando a la función desde JS directo, que es lo que había
  escondido el bug en la verificación anterior del filtro de Prenda).

  Stock/Compras **se dejaron como estaban** (ya en producción, sin
  necesidad de tocar código que ya andaba) — por eso conviven dos estilos
  para la misma idea; no es un olvido, está documentado acá para que no
  parezca inconsistente más adelante.

  Tablas con filtro agregado (columnas categóricas — las de texto libre
  como "Descripción"/"Comentario" no se filtran así, para eso ya está el
  buscador):
  - **Órdenes:** Prenda, Talle, Cliente, Pedido (`window._orPrendaSel` /
    `_orTalleSel` / `_orClienteSel` / `_orPedidoSel`; `window._orRedraw`
    porque `draw()` es un closure de `viewOrdenes`).
    **Fix 2026-12-06** (Flor: "en las ordenes no funciona el filtro por
    prenda"): `005_ordenes.nombre_prenda` es una columna denormalizada
    (snapshot al vender, no un join en vivo a `001_prendas`), y algunas
    filas viejas tenían espacios de más al final/principio -- el filtro
    armaba dos checkboxes que a simple vista eran "la misma prenda" pero
    no matcheaban entre sí (uno filtraba sólo una parte de las ventas de
    esa prenda). `clienteNombre` ya se armaba con `.trim()` en
    `fetchOrdenes()`, por eso el filtro de Cliente sí andaba bien --
    ahora `nombre_prenda` también se trimea ahí (y en
    `fetchOrdenesDashboard()`, que tenía el mismo problema y partía "Top
    prendas vendidas" del Dashboard en dos filas para el mismo caso).
  - **Pedidos:** Cliente, Entrega (`_pedClienteSel`/`_pedEntregaSel`) —
    se suman al filtro rápido Todos/Deben/A entregar que ya existía
    (`.seg`), no lo reemplazan. Esta vista no tenía un `draw()` incremental
    (se re-renderizaba entera con `render()` al tocar el `.seg`) — el
    `onApply` de los dos filtros nuevos es `()=>render()`, mismo mecanismo.
    `pedRedrawRow()` (ver el fix de "no se actualiza" más abajo) también se
    actualizó para tener en cuenta estos dos Sets al decidir si una fila
    sigue vigente después de editar un pedido desde el sheet.
  - **Precios y costos:** Prenda, Talle (`_prPrendaSel`/`_prTalleSel`) —
    `drawPrecios()` ya era global, no hizo falta un `_prRedraw`.
  - **Contabilidad:** Cliente, Receptor (`_faClienteSel`/`_faReceptorSel`;
    `window._faRedraw`).
  - **Gastos:** Categoría, Proveedor (`_gaCatSel`/`_gaProvSel`;
    `window._gaRedraw`) — el filtro se aplica antes de la rama mobile/
    desktop de `draw()`, así que afecta a los dos por igual.
  - **Egresos:** Pagado por, Proveedor, Moneda, Estado (`_egPagadoSel`/
    `_egProvSel`/`_egMonedaSel`/`_egEstadoSel`; `window._egRedraw`) —
    mismo criterio que Gastos (antes de la rama mobile/desktop).
  - **Catálogo (Configuración):** Género, Categoría (`_cfgGeneroSel`/
    `_cfgCatSel`; `window._cfgRedraw`) — Categoría es un array por prenda
    (`p.categorias`), así que el filtro matchea si *alguna* de las
    categorías de la prenda está marcada, no exige que coincidan todas.

  **A propósito sin filtro:** Clientes y Proveedores. Ninguna de las dos
  tiene una columna categórica distinta de la entidad misma (nombre/email/
  teléfono son identificadores, no categorías) — filtrar "por cliente" en
  la tabla de Clientes sería circular con el buscador que ya existe, y
  Proveedores es una lista de 5 filas sin necesidad de filtro.

- **Vender — arquitectura** (rediseño completo 2026-09-27/28, inspirado en
  Shopify POS; ver "Pendiente" al final de este bloque): dos UI enteramente
  distintas que comparten el mismo estado (`cart`, `venta`) y las mismas
  funciones de precio (`unitPrice`, `basePrice`, `cartTotal`, etc. — no hay
  lógica duplicada, sólo cambia cómo se dibuja):
  - **Desktop:** tarjeta única — combobox para elegir/escribir la prenda,
    talles como chips (se tocan, no se listan con precio/stock repetido;
    tocar un chip agrega 1 unidad y cierra el picker solo), carrito con una
    fila compacta por ítem, y checkout (forma de pago, descuento del
    pedido, envío) siempre visible debajo.
  - **Mobile** (`isMobileVender()` = `window.innerWidth<900`, mismo
    breakpoint que el resto de la app): flujo por pasos tipo Smart Grid de
    Shopify POS — `cart` (carrito, con su propio buscador arriba tipo pill,
    igual que el Cart de Shopify POS) ⇄ `search` (tabs
    Productos/Pedidos/Clientes) → `variants` (talles del producto elegido,
    como chips) → vuelve a agregar al carrito. Entrar a la pestaña Ventas
    aterriza directo en `cart` si ya hay ítems, o en `search` si está vacío
    (menos toques para arrancar a vender). Reusa el mismo picker de cliente
    (`openCliente`) que desktop. Estética propia scopeada a clases `.vm-*`
    (botones negros `#1a1a1a`, bordes grises `#e1e3e5`, pills segmentadas) —
    el resto de la app no cambió de look.
    **Nota (rediseño 2026-09-28):** el paso `home` (grilla Agregar cliente /
    Agregar venta / Registrar gasto) que vivía acá adentro se sacó — esa
    grilla ahora es la Home de toda la app (`viewInicioHome`, ver "Home de
    mobile + bottom bar" arriba), no una pantalla de Vender. `vmGoHome()`
    quedó como sinónimo de "volver al carrito" (`vmGoCart()`).
- **Modelo de descuentos de `gestion.html` — Vender** (distinto del "Modelo
  de precios" de abajo, que es de wellspring/carrito; reemplaza un esquema
  viejo de un solo % por línea + $ fijo a nivel pedido, y el 30% automático
  de la Chomba Blanca que existió brevemente — ver nota al final):
  - **Por medio de pago** (automático, sin tocar nada): Transf./Efectivo
    bajan solos el precio de lista a precio de transferencia; Tarjeta se
    queda en lista.
  - **Por ítem** (manual — tocar la prenda en "Ítems del pedido" abre la
    hoja de detalle `openLineItem`: cantidad, descuento, quitar): reemplaza
    al descuento por medio de pago en esa línea (no se suman) y soporta
    **% o $ fijo** con un toggle tipo Shopify. La base sobre la que se
    calcula (`discBasePrice()`) es **precio de lista si la forma de pago es
    Tarjeta, o precio de transferencia si es Transferencia/Efectivo**
    (2026-10-05 — antes era siempre sobre lista sin importar el medio de
    pago; a pedido de Flor). El $ fijo se reparte por unidad
    (`discValue / cantidad`).
  - **Del pedido** (`venta.descuentoTipo`/`descuentoValor` — inline en
    desktop, debajo de "Forma de pago" en mobile): también % o $ fijo, como
    el descuento a nivel carrito de Shopify; el % se calcula sobre el
    subtotal ya con los descuentos de línea aplicados.
  - El subtítulo de cada ítem en "Ítems del pedido" (bajo el nombre/talle)
    muestra **siempre precio de lista**, nunca el precio con descuento o
    medio de pago aplicado — sólo el precio final, a la derecha de la fila,
    cambia. Evita confundir "bajó el precio de lista" con "hay un
    descuento cargado".
  - `005_ordenes.descuento_pct` sigue guardando el % efectivo de la línea
    al vender (se calcula igual venga de un % o de un $ fijo) — sin cambios
    de schema.
  - **Tocar un talle ya agregado crea una línea nueva** (`tapTalle`,
    2026-10-05), no suma cantidad a la existente — mismo criterio que
    `oiTapTalle` en la edición de pedidos (ver abajo), aplicado acá también
    a pedido de Flor: "cuando agrego una prenda idéntica con el mismo talle
    no me la agrega, me la suma". `cartQtyFor(talleId)` (el badge "N en
    pedido" de los chips/variantes) suma la cantidad de todas las líneas de
    ese talle, puede haber más de una. Para sumar cantidad a una línea ya
    cargada se usa el +/- de esa fila (`chQty`), no se reabre el picker.
  - **Nota histórica:** durante un tiempo (2026-09-27/28) Vender aplicó un
    30% OFF automático a la Chomba Blanca, tope 1 unidad por pedido, igual
    que la promo del sitio público — se sacó a pedido de Flor (28/09,
    daba menos control que el esquema de descuentos general de arriba).
    Ya **no existe** en `gestion.html`: la Chomba Blanca es un ítem más,
    sin lógica especial. **La promo del sitio público sigue activa y es
    independiente** — ver "Cart upsell: Chomba Blanca 30% off" más abajo
    (`wellspring.html`/`carrito.html`/`api/orders.js`), no confundir una
    con otra.
- **Edición de pedidos ya creados** (tabs Pedidos/Órdenes; rediseño completo
  2026-09-28 para que se parezca a armar una venta nueva en vez de a una
  tabla editable): la hoja (`oiRenderPedidoSheet`, `openWideSheet`) tiene una
  tarjeta "Prendas" con filas estilo carrito de Vender (`oiRowHtml`, misma
  clase `.cart-line`) — nombre/talle/descuento, stepper de cantidad y
  subtotal siempre visibles, sin modo "editar" aparte; tocar una fila abre
  `oiOpenLineItem` (cantidad, descuento %/$ fijo con toggle, cambio de
  talle, quitar), igual que `openLineItem` en Vender. Para sumar prendas,
  el mismo combobox + chips de talle que Vender desktop (`oiOnPrendaInput` /
  `oiDrawTallePicker` / `oiTapTalle`) reemplaza a los dos `<select>` +
  cantidad de antes — tocar un talle agrega 1 unidad o suma si ya estaba.
  Como sólo existe un slot de hoja (`#sheet`), abrir la hoja de detalle de
  una línea reemplaza el contenido de la hoja del pedido; "Listo" y
  "Quitar" vuelven llamando a `oiRenderPedidoSheet()` (redibuja desde el
  estado en memoria, sin refetch) en vez de cerrar todo — si tocás "Listo"
  sin esto, se cerraba la hoja entera y volvías a la lista de Pedidos.
  Debajo de "Prendas": nota interna (`004_pedidos.notas`) en su propia
  tarjeta, **"Pagos y entrega" fusionados en una sola tarjeta** (antes eran
  dos secciones separadas — "Registrar pago" y "Registrar entrega"), y
  Factura en la suya.
  **Ajustes 2026-10-05:**
  - **Agregar un talle que ya está en el pedido** (`oiTapTalle`) ahora
    siempre crea una línea nueva en `005_ordenes`, aunque ya exista una
    línea de ese mismo talle — antes sumaba cantidad a la existente. Así se
    puede poner un descuento puntual a una sola línea/unidad sin afectar al
    resto del mismo talle (a pedido de Flor: "si pongo un descuento en un
    pedido de 2 prendas, debería poder ser sólo para una"). Para sumar
    cantidad a una línea ya cargada se sigue usando el +/- de esa fila
    (`oiChangeQty`), no el picker de agregar. El badge de cantidad en el
    chip de talle (`oiTalleChips`) ahora suma todas las líneas de ese talle,
    no sólo una.
  - **Base del precio automático y del descuento por línea según forma de
    pago** (`oiDiscBaseFor()`, mismo criterio que `discBasePrice()` de
    Vender): tanto el precio con el que se agrega una prenda nueva
    (`oiTapTalle`) como la base sobre la que se calcula un descuento manual
    de línea (`oiChangeDesc`/`oiLiChangeDisc`/`oiLiSetDiscMode`/
    `oiChangeTalle`) usan **lista si `_pedCurrent.forma_pago` es Tarjeta, o
    transferencia si es Transferencia/Efectivo** — antes siempre usaban
    lista sin mirar la forma de pago del pedido.
  - **Forma de pago del pedido editable:** selector nuevo arriba de
    "Prendas" (`#pd-forma-pago` + botón Guardar, `oiEditFormaPago`) — para
    cuando un pedido se vendió con una forma de pago y en los hechos lo
    terminaron pagando con otra (ej: se cargó como Tarjeta y pagó por
    Transferencia). Al guardar, recalcula `precio_unitario` de cada línea
    **sin descuento manual** (`descuento_pct` 0 o null) al precio de lista
    o de transferencia de `window._pedCatMap` según corresponda — mismo
    criterio que `isCard()`/`priceAfterPaymentMethod()` de Vender. Las
    líneas con un descuento puntual ya cargado (vía `oiOpenLineItem`) **no
    se tocan**: ese descuento reemplaza al automático por medio de pago,
    no se suman (mismo criterio que al vender por primera vez, ver "Modelo
    de descuentos" abajo). Deshabilitado si el pedido ya tiene factura
    emitida (no se puede desalinear el total de una Factura C ya emitida).
  - **"Registrar pago" y "Guardar entrega" ya no cierran la hoja** al
    confirmar (antes sí, y volvías a la lista de Pedidos) — ahora
    refrescan `_pedCurrent` en memoria (sin refetch) y redibujan la hoja
    entera (`oiRenderPedidoSheet()`), para poder registrar el pago y
    ajustar el estado de entrega en la misma visita. El selector "Forma de
    pago" de "Registrar pago" (`#pg-forma`, para dejar asentado cómo se
    recibió *ese* pago puntual — no tiene por qué coincidir con la forma de
    pago del pedido si hubo pagos parciales con medios distintos) viene
    preseleccionado con la forma de pago del pedido en vez de arrancar
    siempre en "Tarjeta (Nave)".
  **Fix 2026-12-06** (Flor: "cuando edito y pongo que se entregó, después
  no aparece el detalle de entregado — como si hiciera falta recargar la
  página"): `savePago`/`saveEntrega`/`oiRecalcTotals`/`oiEditFormaPago`/
  `guardarNotaPedido` mutaban el pedido en memoria y después hacían
  `DATA.pedidos=null` (para forzar un refetch en la próxima visita a la
  pestaña) pero **nunca redibujaban la fila de la lista de Pedidos que
  seguía de fondo, detrás del sheet** — por eso se veía desactualizada
  hasta recargar o cambiar de pestaña e volver. Se agregó `pedRowHtml(p)`
  (template de una fila, reusable) y `pedRedrawRow(p)` (busca la fila por
  `#ped-row-<id>`, la redibuja con el dato ya mutado en memoria — sin
  volver a pedir nada al server — y si el pedido ya no matchea el filtro
  activo tipo "A entregar" la saca de la lista en vez de dejarla
  desactualizada) y se llama desde los cinco lugares de arriba en vez de
  vaciar `DATA.pedidos` (que de paso descartaba datos buenos sin
  necesidad: el pedido ya estaba al día en memoria).
  **Ajuste 2026-12-06 (2)** (Flor: "cargué un pago dos veces y quiero
  eliminarlo pero no puedo"): la tarjeta "Pagos y entrega" sólo mostraba
  el saldo, nunca el detalle de cada pago de `006_pagos` — no había forma
  de ver ni borrar uno puntual. `openPedido()` ahora también trae los
  pagos del pedido (`window._pedPagos`) y `oiPagosListHtml()` los lista
  arriba del formulario, cada uno con su botón ✕ (`eliminarPago()`, con
  confirmación, resta el monto de `monto_pagado`/`saldo` en memoria y
  redibuja sin refetch). Además, a pedido de Flor, el formulario
  "Registrar pago" **desaparece** cuando el pedido ya está saldado
  (`saldo<=0.5`, mismo umbral que usa el resto de la app) — en su lugar
  se ve un "✅ Pedido pagado por completo".
- **Pendiente (a futuro, sesión aparte):** Flor pidió eventualmente llevar
  más de la arquitectura de `gestion.html` a un estilo más parecido a
  Shopify POS — la Home de mobile, Vender y la edición de pedidos ya se
  hicieron (2026-09-28), Stock también (2026-11-10). Todas las pestañas ya
  son alcanzables en mobile desde la Home (2026-12-06, ver arriba) pero
  Precios/Compras/Contabilidad siguen siendo la tabla tipo Excel de
  escritorio sin un rediseño mobile dedicado (a diferencia de Gastos y
  Egresos, que ya tienen su versión lista+hoja) — retomar si hace falta.
- **Facturación ARCA + Drive:** desde Pedidos se emite Factura C real (acción
  `facturar-supabase` de `api/erp.js`). Al emitir se genera el PDF (reusando
  `/factura.js` + `/factura-pdf.js`, los mismos scripts estáticos que usaba
  `/erp`, ahora archivado) y se sube a Google Drive en segundo plano vía la
  acción `drive-factura`; el link queda en `007_facturas.drive_link` y se ve
  como botón/link "Ver factura en Drive" en el pedido y en la tabla de
  Contabilidad.
- **Tráfico del sitio (GA4):** en el Dashboard, botón "Ver tráfico" que
  carga bajo demanda (acción `ga4-metrics` de `api/erp.js`, Supabase Auth) —
  portado desde el panel `/admin` viejo antes de archivarlo.
  **Ajustes 2026-12-06** (a pedido de Flor, tanda de 9 features): selector
  de mes (`#ga4-month`, últimos 12 meses + "Últimos 30 días" default) que
  filtra overview/páginas/canales/día vía `?month=YYYY-MM` en
  `ga4-metrics` (`monthRange()` en `api/erp.js`); gráfico nuevo "Sesiones
  por mes" (dimensión `yearMonth`, fijo a los últimos 12 meses completos,
  no depende del selector) además del de por día, que ahora queda acotado
  al mes elegido en vez de fijo a 30 días. Bloque de texto fijo explicando
  qué es el rebote + la página con más rebote entre las más vistas
  (`bounceRate` sumado al reporte de páginas). Breakdown nuevo "Origen
  detallado (fuente / medio)" con la dimensión `sessionSourceMedium` (en
  vez de `sessionDefaultChannelGroup`, que agrupa el QR de los folletos
  junto con otro tráfico) para poder ver aparte las sesiones con
  `utm_medium=qr`. Todo esto vive en `loadGA4()`/`getGA4Metrics()` — no
  son endpoints nuevos (sigue siendo la misma acción `ga4-metrics`), así
  que no suma al límite de 12 funciones de Vercel Hobby.
  **Ajuste 2026-12-06 (2)** (a pedido de Flor: "una opción custom con
  calendario para poner desde hasta"): el `<select>` de mes suma una
  opción "Personalizado..." (`ga4MonthChanged()`) que muestra dos
  `<input type="date">` (desde/hasta, `#ga4-from`/`#ga4-to`) — no se
  dispara solo, hace falta elegir las dos fechas y tocar "Ver tráfico"
  (`ga4VerTrafico()`, valida que `desde <= hasta`). `getGA4Metrics` acepta
  `?from=YYYY-MM-DD&to=YYYY-MM-DD` (`dateRangeFromQuery()`, prioridad sobre
  `month` si vienen los dos) y devuelve el `range` resuelto en la
  respuesta para que el label de "Sesiones por día" muestre el rango real
  elegido (mes o personalizado), no sólo cuando es por mes.
- **Ventas por canal (Web vs. WhatsApp/en persona)** (2026-12-06): tarjeta
  nueva en el Dashboard, arriba de "Tráfico del sitio" — cuenta cuántos
  pedidos de `getPedidos()` tienen `canal="web"` (checkout de
  `carrito.html`, vía `api/orders.js`) contra el resto ("manual", cargado a
  mano en Ventas — en la práctica WhatsApp o en persona). Depende de la
  columna `004_pedidos.canal` (ver migración `14_canal_config.sql` abajo);
  hasta que no se corra esa migración, `p.canal` no existe y todo cae en
  "manual" por default (`ventaCanalHtml()`), que es un resultado razonable
  igual (ver la migración para el detalle de por qué el default es
  correcto también para los pedidos históricos).
- **Objetivos** (2026-12-06, solapa nueva): progreso del mes contra el
  objetivo de prendas vendidas de ESE mes. KPIs de vendidas/cumplimiento/
  ritmo actual/ritmo necesario para el resto del mes + barra de progreso
  arriba (sólo si el mes en curso ya tiene un objetivo cargado), y abajo
  una tabla con **un objetivo editable por mes** (`objetivosMesesRange()`,
  rango fijo junio 2026 a diciembre 2027, 19 filas — pedido explícito de
  Flor) con columnas Mes/Objetivo (input, se guarda solo con `onchange` vía
  `guardarObjetivoMes()`)/Vendidas/Cumplido. Usa las mismas `005_ordenes`
  que el Dashboard (`fetchOrdenesDashboard()`), sin pegarle de nuevo a
  Supabase.
  **Ajuste 2026-12-06 (2):** la primera versión usaba un solo objetivo para
  todos los meses (`016_config.objetivo_mensual_prendas`, migración 14) —
  Flor pidió poder cargar un objetivo distinto por mes, así que se
  reemplazó por `017_objetivos_mensuales` (migración 15, una fila por mes).
  `016_config` queda sin uso (no se borró, por las dudas, pero
  `gestion.html` ya no lo lee ni lo escribe).
- **Finanzas** (2026-12-06, solapa nueva): cashflow mensual — Ventas
  (`005_ordenes`), Compras (`009_compras`), Gastos (`013_gastos`) e
  Inversiones (`015_egresos`, convertido a ARS con el dólar blue del día
  para las filas en USD) mes a mes, con flujo neto operativo
  (ventas−compras−gastos) y acumulado histórico. KPI "¿Recuperamos la
  inversión?" compara el acumulado histórico total contra el total
  aportado en egresos. El acumulado se calcula sobre *todo* el historial
  disponible aunque la tabla sólo muestre los últimos 12 meses (para que
  el acumulado mostrado sea el real, no se resetea al recortar la tabla).
- **Configuración (Ajustes)** (2026-12-06, solapa nueva, a pedido de Flor:
  "cosas que no se usan tanto como por ejemplo la lista de proveedores, la
  de egresos también"): agrupa Proveedores y Egresos, que ya no tienen
  botón propio en el sidebar/Home. `viewProveedores`/`viewEgresos` no
  cambiaron en nada (siguen recibiendo un contenedor y `force` como
  siempre) — `viewAjustes` las embebe completas, una abajo de la otra, en
  dos `<div>` propios (`#ajustes-proveedores`/`#ajustes-egresos`) dentro de
  la misma pantalla. No confundir con la solapa "Catálogo" (nombre interno
  `configuracion`, preexistente) — quedó igual, es una pestaña distinta.
  **Ajuste 2026-12-06 (2)** (Flor: "los egresos se veían distinto, tipo
  tabla, antes — que se vea igual dentro de la pestaña de configuración"):
  la primera versión era un menú de 2 tarjetas que llevaban a
  `go('proveedores')`/`go('egresos')` (una pantalla intermedia antes de
  llegar a la tabla real) — se sacó ese menú y ahora las dos vistas
  completas se renderizan directo en Configuración, sin un paso intermedio
  ni cambios de pantalla.
- **Clientes — resumen y rankings** (2026-12-06, a pedido de Flor):
  además del conteo que ya tenía el título, 2 tarjetas (total de clientes /
  con compras registradas) y 2 tablas nuevas arriba del buscador de
  siempre: **top 10 más fieles** (por cantidad de prendas de `005_ordenes`,
  con la facturación al lado) y **clientes para reactivar** (los 10 con la
  compra más vieja según `104_pedidos_con_saldo`, con los días desde esa
  compra y un botón que abre WhatsApp con un mensaje genérico ya armado —
  `reactivarCliente()`, reusa `waNumber()`). `clientesStats()` calcula
  ambos a partir de `getOrdenes()`/`getPedidos()`, ya cacheados por las
  pestañas Órdenes/Pedidos — no agrega ningún fetch nuevo a Supabase.
- **Gastos — categorías extensibles** (2026-12-06, a pedido de Flor: "que
  se pueda agregar nuevas categorias si quisieramos"): los 3 lugares donde
  se elegía categoría (alta nueva, edición inline de la tabla, hoja de
  detalle mobile) eran un `<select>` cerrado a `GASTO_CATEGORIAS`. Se
  agregó "Marketing" a esa lista base.
  **Primer intento (reemplazado el mismo día):** `<input list="...">` +
  `<datalist>` de sugerencias — esto es lo que el propio CLAUDE.md ya
  documentaba como intención original ("texto libre con sugerencias en un
  datalist, no enum"), pero Flor lo probó y no le gustó: "se ve feo, las
  categorías se ven raras" (el `<input>` no hereda el estilo de
  `table.pr-table td select`, que sí tienen las demás celdas tipo
  `<select>`) y "no veo la opción para agregar una nueva" (nada indicaba
  que se podía escribir libre).
  **Solución final:** sigue siendo un `<select>` (mismo look que siempre)
  con un último `<option>` fijo "+ Agregar categoría nueva…"
  (`gastoCatSelectOptionsHtml()`); elegirlo pide el nombre con un
  `prompt()` y lo agrega como opción nueva (`gaCatOnChange()`, reusa una
  ya existente con el mismo nombre si alguien ya la escribió esta
  sesión). `gastoCatOptions()` (la lista base + cualquier categoría ya
  usada en `DATA.gastos`) sigue igual, sólo cambió cómo se ofrece agregar
  una nueva.
- **Catálogo (Configuración) como backend completo** (2026-12-06, a
  pedido de Flor: "que funcione como un backend de lo que esta en
  supabase y figura en la pagina"): la ficha de una prenda (`openPrenda`)
  ahora tiene una sección "Editar prenda" (nombre, género, categorías,
  descripción, foto1, foto2 — `guardarPrenda()`, `update` a
  `001_prendas`) — antes esos campos sólo se podían cargar una vez, al
  crear la prenda (`crearPrenda`), sin forma de corregirlos después. El
  sheet de talle (`openEditarTalle`) ahora permite editar el talle y el
  SKU (`guardarTalle()`) y **eliminar el talle** (`eliminarTalle()`, con
  confirmación — si tiene compras/ventas asociadas, Postgres lo rechaza
  por FK y `friendlyError()` ya traduce ese mensaje). A cambio, **se sacó**
  de ahí "Registrar compra a proveedor" y el selector de Estado (pedido
  explícito de Flor: "no hace falta que registrar compra a proveedor, ni
  estado") — eso vive sólo en la solapa Compras (`addLineaCompra`) desde
  ahora; la función vieja `registrarCompra()` se borró por completo (no
  quedaba ningún otro lugar que la llamara).

**Migraciones de Supabase corridas manualmente en el SQL Editor** (no hay
forma de correr DDL desde una sesión de Claude Code en la nube, ver abajo —
quedan documentadas acá para no perder el rastro):
`supabase/data/05_rediseno_ddl.sql`, `06_rls_app.sql`, `07_drive_link.sql`,
`08_rls_wellspringbeta.sql`, `09_ordenes_notas_drivelink.sql` (agrega
`007_facturas.drive_link` si no estaba, `005_ordenes.descuento_pct`,
`004_pedidos.notas`, y recrea la vista `104_pedidos_con_saldo` con `notas`
al final del `select` — Postgres no deja insertar columnas en el medio de
una vista con `create or replace view`, sólo al final).

`supabase/data/10_gastos.sql` (013_gastos), `12_egresos.sql` (015_egresos) y
`13_dolar_blue.sql` (014_dolar_blue) — las tres **corridas y confirmadas**
2026-09-27. Datos cargados: 10 gastos y 8 egresos del Excel, y 112 días de
cotización del dólar blue (2026-06-08 a hoy, vía api.argentinadatos.com).
Verificado end-to-end (Playwright con cuenta de prueba descartable + cálculo
independiente contra la API de Supabase): Dashboard, tab Egresos y tab
Gastos andando sin errores.

`supabase/data/14_canal_config.sql` — **corrida y confirmada** 2026-12-06
(tanda de 9 features): agrega `004_pedidos.canal` (default `'manual'`),
recrea `104_pedidos_con_saldo` con `canal` al final del `select`, y crea
`016_config` (fila única, `objetivo_mensual_prendas`) con su RLS.
Verificado vía API REST (anon key) que `104_pedidos_con_saldo` ya devuelve
`canal` en cada fila — la tarjeta "Ventas por canal" del Dashboard y la
solapa Objetivos ya pueden funcionar de verdad (antes de esto, con la
migración sin correr, caían a los defaults razonables documentados en sus
propias secciones más arriba, sin romper nada).

`supabase/data/15_objetivos_mensuales.sql` — **corrida y confirmada**
2026-12-06: crea `017_objetivos_mensuales` con su RLS y precarga jun 2026 -
dic 2027. Verificado que la tabla existe vía API REST (devuelve 200, antes
daba error de relación inexistente) -- la pestaña Objetivos ya puede
guardar el objetivo de cada mes de verdad.

---

## Modelo de precios

- El ERP guarda el **precio de transferencia** (precio real de venta con descuento).
- En la web se muestra: **precio de lista = transferencia × 1.15** (aproximado).
- Framing: se muestra el precio de lista y la transferencia aparece como **descuento**, NO como recargo.
- **Pago con tarjeta (Nave):** sin descuento — el cliente paga el precio de lista completo. 3 cuotas sin interés.
- **Pago por transferencia:** precio con descuento (precio de transferencia del ERP).
- El total enviado a Nave = subtotal a precio de lista (sin descuento).

---

## Entrega — Retiro / Envío a domicilio (carrito.html)

Agregado 2026-12-06 a pedido de Flor. En el checkout de `carrito.html`,
entre "Tus datos" y "Forma de pago", hay un selector real (`.pago-option`,
mismo look que el de forma de pago) con dos opciones de entrega:

- **📍 Retiro por Barrio Habitat** (default): muestra la dirección/horario/
  link a Maps de siempre, inline en vez de en el accordion de abajo (los
  dos accordion items viejos "Punto de retiro"/"Envío a domicilio" se
  sacaron, esa info ahora vive acá; sólo queda "Políticas de cambio" en el
  accordion).
- **🛵 Envío a domicilio**: pide la dirección (`#inp-direccion`, obligatoria
  sólo si está seleccionada esta opción — `validate()`) y muestra una
  leyenda distinta según si el pedido llega al umbral de envío sin cargo
  (`ENVIO_GRATIS_DESDE = 130000`, duplicado a propósito en `carrito.html`,
  `api/orders.js` y `confirmacion.html` — no hay un lugar común donde
  vivan los tres):
  - Si **no** califica: "Dejanos tu dirección para que te confirmemos el
    costo de entrega."
  - Si **califica** (pedido grande): "🎉 ¡Tu pedido califica para envío sin
    cargo! Dejanos tus datos para coordinar la entrega."
  El umbral se evalúa sobre el precio de **lista** del carrito (mismo
  criterio en los tres lugares — nunca sobre el precio ya con descuento
  por transferencia, que daría un umbral más difícil de alcanzar que el
  que el cliente vio en pantalla).

**Qué se guarda:** `metodoEnvio`/`direccion` viajan a `/api/orders`, que
server-side (nunca confiando en lo que calculó el browser, mismo criterio
que los precios) recalcula el subtotal de lista para decidir si califica
envío sin cargo, y guarda:
- `004_pedidos.envio`: `"Retiro Habitat"` o `"Envío a domicilio"` (mismos
  dos valores que ya usaba el selector "Método" de `gestion.html` — no
  hizo falta tocar esa pantalla).
- `004_pedidos.cargo_envio`: siempre `0` al crear el pedido — el costo del
  envío NO se cobra en el checkout, se confirma después por WhatsApp.
- `004_pedidos.notas`: si es domicilio, `"Dirección de entrega: <dirección>.
  Envío sin cargo (pedido grande) -- coordinar entrega."` o `"...Envío a
  coordinar -- confirmar costo con el cliente."` según corresponda — es el
  único lugar donde vive la dirección (no hay columna propia, no se migró
  el schema para esto); Flor/Fede la ven en la tarjeta "Nota interna" del
  pedido en `gestion.html`.

También se actualizaron: el mail de notificación de pedido
(`api/mail/send-order-notification.js`, nueva fila "Dirección de entrega"
si corresponde) y `confirmacion.html` (el texto "para coordinar el retiro"
y la fila "Envío: Gratis (Retiro)" eran fijos siempre, ahora dependen de
`metodoEnvio` guardado en `sessionStorage`).

---

## Pagos — Nave

Integración con pasarela Nave para tarjeta débito/crédito.  
- Auth contra `services.apinaranja.com`
- Creación de pago contra `api.ranty.io`
- El popup de checkout abre en `window.open("about:blank")` inmediatamente al hacer clic (antes de la llamada async), para no ser bloqueado en mobile.
- Variables de entorno requeridas en Vercel: `NAVE_ENV`, `NAVE_CLIENT_ID`, `NAVE_CLIENT_SECRET`

---

## Variables de entorno (todas en Vercel)

| Variable | Uso |
|---|---|
| `SPREADSHEET_ID` | Google Sheet del ERP |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Service account para leer el Sheet |
| `GOOGLE_PRIVATE_KEY` | Clave privada del service account |
| `NAVE_ENV` | `prod` o `sandbox` |
| `NAVE_CLIENT_ID` | Credencial Nave |
| `NAVE_CLIENT_SECRET` | Credencial Nave |
| `SMTP_USER` | Gmail para notificaciones de pedidos |
| `SMTP_PASS` | App password de Gmail |
| `SUPABASE_URL` | Proyecto Supabase (no es secreta, pero vive acá igual) |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend (`api/_supabase.js`, `api/orders.js`, etc.) — nunca se expone al browser |
| `ARCA_CUIT` | CUIT para facturación ARCA |
| `ARCA_CERT` | Certificado ARCA |
| `ARCA_KEY` | Clave ARCA |
| `ARCA_PTO_VTA` | Punto de venta ARCA |
| `ARCA_ENV` | `homologacion` o `produccion` |

Para desarrollo local: pedirle a Fede el archivo `.env.local` (no está en el repo).

`ADMIN_PASSWORD` queda en Vercel sin uso real (el código legacy que la
validaba está archivado o inalcanzable — ver "Datos" arriba) — se puede
borrar de Vercel el día que se confirme que nada la necesita, no es urgente.

---

## Accesos y configuración (para poder editar el proyecto)

### GitHub
- Repo: `github.com/skyingenieria/nord-uniformes` (público).
- Una sesión de Claude Code accede vía la integración de GitHub del
  entorno — no hace falta ningún token manual, puede leer, commitear y
  pushear directo a ramas que no sean `main` sin pedir nada más (ver
  "Flujo de trabajo recomendado" abajo). Mergear a `main` dispara el
  deploy automático en Vercel.
- Fede administra los colaboradores/permisos del repo si hace falta dar
  acceso a alguien más.

### Supabase
- Proyecto: `https://piaagjddrrcbijienvll.supabase.co` (región
  `sa-east-1` — ver "Datos" arriba para el detalle completo del esquema).
- **Dashboard de Supabase** (SQL Editor, Table Editor, Auth, logs): login
  con la cuenta de Fede o Flor en `supabase.com` — pedirles que inviten a
  alguien más al proyecto si hace falta.
- **Claves:**
  - `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` ya están cargadas en Vercel
    (tabla de variables de entorno arriba) — no hace falta tocarlas.
  - Para desarrollo local, en `.env.local` (no versionado) — pedirle el
    archivo a Fede.
  - La `anon key` pública (la usan `wellspring.html`, `carrito.html` y
    `gestion.html` para hablar directo con Supabase vía RLS desde el
    browser) está hardcodeada en esos archivos — no es secreta.
- **Cambios de schema (DDL/SQL a mano):** sólo desde el SQL Editor del
  dashboard de Supabase (ver arriba "Cómo se hizo el SQL Editor de
  Supabase confiable" para tips). Una sesión de Claude Code en la nube
  **no puede conectarse directo a Postgres** (5432/6543 da timeout, sólo
  sale por HTTPS — ver el aviso más arriba) — para eso, armar el SQL acá y
  pedirle a Fede/Flor que lo corran en el SQL Editor, o guiarlos paso a
  paso.
- **Datos (leer/escribir filas):** la API REST de Supabase (`supabase-js`
  o `SUPABASE_URL/rest/v1/...`) anda perfecto desde cualquier sesión,
  incluida una de Claude Code en la nube — es lo que se usó para toda la
  carga de datos real y para crear/borrar cuentas de prueba descartables
  al verificar cambios en vivo con Playwright.
- **Proyecto pausado por inactividad (plan Free):** Supabase pausa el
  proyecto con poca actividad en 7 días seguidos. GitHub Action
  `.github/workflows/keep-supabase-alive.yml` (2026-10-19) le hace un
  ping diario para que nunca llegue a ese umbral.
  **Incidente 2026-11-16:** el proyecto se pausó igual estando el cron
  activo (corría lunes y jueves, cada 3-4 días, bien dentro de la ventana
  de 7 días). Según la doc oficial de Supabase
  (`supabase.com/docs/guides/platform/free-project-pausing`), lo que
  cuenta no es "no pasar de 7 días sin ningún request" sino *"a few user
  requests to the database each day over the previous week"* — quiere
  señal **todos los días**, no alcanza con pasar cada pocos días por
  debajo del umbral. Por eso el cron se cambió a diario (`0 12 * * *`,
  antes `0 12 * * 1,4`).
  **Incidente 2026-12-27 (más serio — 5 días de catálogo público caído sin
  que nadie lo notara):** el workflow diario corrió bien, sin faltar un
  solo día, hasta el 26/12 — y el proyecto se pausó igual el 27/12. El
  ping de ese momento hacía sólo un `SELECT` de lectura por la API REST
  (anon key) a `001_prendas`. Según reportes de otros usuarios de Supabase
  (no hay confirmación oficial de Supabase sobre esto), un `SELECT` de
  lectura a veces no cuenta como "actividad de base de datos" suficiente
  para el chequeo de pausa — haría falta una escritura real. Se cambió el
  workflow a:
  1. Una **escritura real** (upsert de la cotización del dólar blue del
     día a `014_dolar_blue`, vía `service_role` key para saltar RLS — el
     anon key no tiene permiso de escritura ahí) en vez de sólo un
     `SELECT`. De paso mantiene esa tabla al día aunque nadie abra el
     Dashboard de `gestion.html` por un tiempo (el otro mecanismo que la
     actualiza, ver abajo en "Google Analytics 4"... en realidad ver la
     entrada de `014_dolar_blue` en el esquema arriba).
  2. Un **email de aviso a Flor y Fede** si el job falla (acción
     `dawidd6/action-send-mail`), para enterarse el mismo día en vez de 5
     días después como pasó esta vez.

  **Ojo: esto no es una garantía** — no hay ninguna fuente oficial de
  Supabase que confirme que una escritura evita la pausa con certeza (la
  única garantía real es pasar a un plan pago, que nunca se pausa por
  inactividad; Flor/Fede decidieron seguir en el plan Free por ahora y
  mitigar con esto + el aviso por email). Requiere 3 secrets cargados a
  mano en GitHub (Settings → Secrets and variables → Actions de este
  repo, no en Vercel): `SUPABASE_SERVICE_ROLE_KEY`, `SMTP_USER`,
  `SMTP_PASS` — los valores ya existen en Vercel, sólo hay que copiarlos.
  Sin esos 3 secrets el workflow falla siempre (y manda el email de
  aviso por eso, no por una pausa real de Supabase).

  Si Supabase se pausa igual (por ejemplo, si GitHub Actions estuvo caído
  varios días, o si el workaround de la escritura tampoco alcanza), se
  reactiva a mano desde el dashboard de Supabase (botón "Restore" en la
  página del proyecto — la doc oficial dice que se puede restaurar hasta
  1 año después de pausado).

### Vercel
- Deploy automático al pushear/mergear a `main` (ver "Flujo de trabajo
  recomendado" abajo). Lo administra Fede desde el dashboard de Vercel,
  conectado al repo de GitHub — ahí viven las variables de entorno (tabla
  arriba), el historial de deploys y los logs de las funciones serverless.

---

## Imágenes de productos

- Viven en `/images/` dentro del repo.
- Las rutas en 001_prendas.foto1/foto2 son del tipo `/images/NombreArchivo.webp`
  (ver migración a WebP abajo — antes eran `.png`).
- Al agregar una imagen nueva: comprimirla primero (ver receta de
  `scripts/optimize-images.js` abajo — WebP, no PNG) y commitearla al repo.
- Las fotos de referencia originales están en Google Drive: `G:\.shortcut-targets-by-id\1Z3qJKl0VSrF144Z_IEh6PLtTPkRYPRsi\NORD UNIFORMES\Wellspring Pilar\Marketing\Página Web Wellspring\images\`

### Migración a WebP (2026-12-06, a pedido de Flor: "las fotos tardan mucho en cargar")

Las fotos originales eran PNG sin comprimir, exportadas directo (fotos
"foto1/foto2" de 1-3.7 MB cada una, 69 MB en total para 61 archivos) — el
catálogo público (`wellspring.html`) cargaba varias docenas de estas en la
grilla, de ahí la demora. `scripts/optimize-images.js` (nuevo) convierte
todo `/images/*.{png,jpg}` a `.webp` (resize a máx. 1200px de ancho —
cubre de sobra la columna de imagen del modal de producto, `min(1100px,
95vw)/2`, a 2x retina — + calidad 82, mozjpeg-equivalente vía `sharp`):
resultado, **69 MB → 2.8 MB** (~96% menos), escribiendo los `.webp` al
lado de los originales sin tocar nada más. Correrlo de nuevo (sobreescribe)
cada vez que se agreguen fotos nuevas sin comprimir.

**Dos pasos separados a propósito, por el orden de deploy:**
1. **Referencias hardcodeadas en `wellspring.html`** (las imágenes de guía
   de talles del combo `guiaImgMap`, el logo del header, `og:image`/
   `twitter:image`) — estas viven en el repo, así que se actualizaron a
   `.webp` en el mismo commit que los archivos nuevos. Sin riesgo: no
   dependen de nada externo, cambian y se despliegan juntas.
2. **`001_prendas.foto1`/`foto2` en Supabase** (las fotos de producto
   reales, una por prenda) — **NO se tocan en este commit**. Si se
   actualizara la base ahora, el sitio en producción (que todavía corre el
   `main` viejo, sin los `.webp` deployados) se quedaría pidiendo archivos
   que no existen hasta que termine el deploy — rompería las fotos del
   catálogo en vivo. `scripts/update-fotos-webp.js` (nuevo, dry-run por
   default, `--apply` para escribir) hace ese cambio — **correrlo recién
   después de confirmar que el deploy con los `.webp` nuevos ya está live**.
   Hasta que se corra, los PNG viejos siguen en el repo sin tocar (no se
   borraron) — el sitio sigue funcionando exactamente igual que antes,
   sólo que ahora conviven con los `.webp` nuevos todavía sin usar.
3. **Pendiente, recién después del paso 2:** una vez confirmado que las
   fotos de producto cargan bien desde Supabase con las rutas `.webp`,
   borrar los PNG/JPG viejos del repo en un commit de limpieza aparte.

También se agregó `decoding="async"` a todos los `<img>` del catálogo
(grilla, modal de producto, thumbnails, guía de talles) — `loading="lazy"`
ya estaba en la grilla desde antes, no se tocó.

---

## Flujo de trabajo recomendado

```bash
# Antes de empezar algo nuevo
git checkout main
git pull origin main
git checkout -b nombre-del-cambio

# Trabajar, commitear...
git add archivo-modificado.html
git commit -m "descripción del cambio"
git push origin nombre-del-cambio

# En GitHub: crear Pull Request → mergear a main → Vercel despliega automáticamente
```

No trabajar directo en `main` para evitar conflictos entre los dos.

---

## Google Analytics 4

Property ID: `541705478`  
Se usa en `api/erp.js` (acción `ga4-metrics`, Supabase Auth) para el tab
Dashboard de `gestion.html`.  
UTM tracking activo para QRs de folletos: `utm_medium=qr`, fuentes `via_publica`, `folleto`, `cartelera_colegio`.

---

## Facturación ARCA (ex-AFIP)

- Desde `gestion.html`, tab Pedidos → "Emitir Factura C" (acción
  `facturar-supabase` de `api/erp.js`).
- Monotributo → Factura C (CbteTipo 11, sin IVA). El PDF se guarda en Google
  Drive (acción `drive-factura`), link en `007_facturas.drive_link`.
- Estado: en producción, funcionando con certificado y env vars reales.
