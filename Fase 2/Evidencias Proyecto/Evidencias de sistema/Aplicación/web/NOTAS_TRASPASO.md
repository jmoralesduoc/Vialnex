# Web de usuarios y roles: estado al 18-10-2026

Para levantarlo: `npm install`, copiar `.env.example` a `.env.local` con la API key, y luego `npm run dev`.
También funcionan `npm test` y `npm run build`.

## Hecho, contra el contrato de `INSTRUCTIVO_WEB_USUARIOS.md`

- Se borraron los datos de ejemplo y el acceso de demostración. Si la API falla, la pantalla lo dice.
- Los roles salen de `GET /v2/roles`. No hay listas de roles en el código.
- El menú y la protección de rutas usan los `modulos` que llegan en el login. `src/routes/modulos.ts` es
  solo el catálogo de módulos de la web; qué rol abre qué módulo se asigna en la pantalla de roles.
- El alta va sin contraseña y con RUT y teléfono. `avisoCorreo` se muestra como aviso, no como error, y en
  el listado aparece «Pendiente de primer ingreso».
- Detalle (`/usuarios/:id`) y modificación (`/usuarios/:id/editar`). El `PUT` manda el formulario completo
  y los roles reemplazan el conjunto.
- El detalle tiene historial: creación, última modificación y último acceso. Si un cambio tiene fecha pero
  no autor, aparece «Fuera de la aplicación».
- Pantalla de roles (`/usuarios/roles`): permite crear y modificar roles, con sus banderas y sus módulos.
  No hay borrado: un rol se retira quitándole la web y la app. Antes de renombrar un rol se pide confirmación.

## Criterio de validación

- El cliente solo comprueba que lo obligatorio no esté vacío.
- Las reglas de negocio las bloquea la API: accesos y roles, RUT válido y único, correo único.
- El cliente solo avisa, sin bloquear.

## Pendiente

Probar contra el servidor en el deploy. Lo que la web todavía no comprobó con respuestas reales:

- la forma de `GET /v2/usuarios`: la web acepta un arreglo o `{ datos }`;
- que el login y `GET /v2/usuarios/:id` traigan `modulos`;
- en la pantalla de roles, que elegir «Ninguno» como perfil móvil (se manda `perfilMovil: null`) quede
  como null y no como el texto «null»;
- que retirar un rol (`web: false, movil: false`, sin mandar `modulos`) le vacíe los módulos.

Si algo de eso falla, lo más probable es que la diferencia esté en `src/api/usuarios.ts` y
`src/api/roles.ts`, donde están los tipos de cada respuesta.

Los módulos mantenimiento, personal y zoom-camiones quedan sin asignar a propósito, hasta que
existan sus pantallas.

## Flota y dashboard (módulos `flota` y `dashboard`)

(Actualizado el 21-10-2026: ver «Rutas, personal y flota contra la API». Lo que sigue describe el diseño original;
la asignación conductor–camión y el alta de camiones y conductores ya no existen en la web.)

- Gestión de flota (`/flota`): camiones, conductores, asignación de camión y aviso de revisión técnica
  (30 días o menos).
- En la flota solo se registra a mano el mantenimiento. «En ruta» y «En bodega» se deducen de las rutas
  (`estadoOperativo` en `src/lib/flota.ts`): en ruta si el camión tiene una ruta en curso.
- Nueva ruta elige camión y conductor de la flota. No ofrece camiones en mantenimiento ni con una ruta
  abierta, y `crearRuta` lo vuelve a comprobar. Una revisión técnica vencida solo avisa, no bloquea.
- Dashboard (`/dashboard`): indicadores y barras calculados en `src/lib/dashboard.ts` a partir de ventas,
  rutas, flota y monitoreo.

Pendiente: el conductor que se elige en una ruta no actualiza la asignación de camión de la flota, así que
puede aparecer «Sin conductor» en un camión que sí tiene ruta.

## Modo oscuro

- Botón de sol/luna en la barra superior de todas las pantallas, y flotante en login, recuperar clave y 404
  (`src/components/layout/BotonTema.tsx`). Sin elección guardada se usa la preferencia del sistema; la elección
  se guarda en `localStorage` (`vialnex.tema`). `index.html` aplica el tema antes de pintar, para que no parpadee.
- Los colores son tokens que cambian con la clase `dark` de `<html>` (`src/index.css`): `text-ink`, `bg-surface`,
  `text-link`, `bg-bg`, `border-border`. No usar `text-dark` ni `bg-white` en pantallas nuevas: `bg-dark` es solo
  el fondo de la barra lateral y de las pantallas de acceso. Los colores de estado (rojo, ámbar, verde) llevan
  su variante `dark:`.

## Bodegueros y reparto de órdenes

- (Cambiado el 21-10-2026.) Ya no hay reparto automático en el navegador: la asignación se hace a mano y se guarda con
  `PATCH /v2/ordenes/:id/asignacion` (solo administración; la API responde 403 a los demás). Se puede cambiar mientras
  la orden siga en bodega. Ver «Órdenes y bodega contra la API».
- Los bodegueros salen de `GET /v2/personal?rol=bodega` (`src/services/bodegueros.service.ts`). Sin acceso a la app
  móvil no se ofrecen: la API no deja asignarles órdenes.
- «Bodega y carga» tiene el filtro «A mí» (`asignada_a=yo`, que la API resuelve con el token).

## Disponibilidad y documentos (módulo `mantenimiento`) y personal

Los camiones son de proveedores externos: la empresa no los lleva al taller ni paga sus mantenciones. Por eso el
módulo que al principio se llamó «Mantenimiento» ahora registra cuándo un camión no puede salir y controla sus
documentos. Se mantienen el id `mantenimiento` y la ruta `/mantenimiento` porque los roles ya guardan ese nombre;
solo cambia el nombre que se ve («Disponibilidad y documentos», en `src/routes/modulos.ts`).

Datos simulados en memoria, como el resto. Servicios: `disponibilidad.service.ts`, `personal.service.ts`,
`bodegueros.service.ts` y `flota.service.ts`.

- Cada camión tiene proveedor y tres vencimientos: revisión técnica, permiso de circulación y seguro obligatorio.
  Un documento vencido o a 30 días o menos de vencer aparece en Gestión de flota, en esta pantalla, en el dashboard
  y como aviso al crear una ruta con ese camión. Solo avisa: no bloquea (regla en `src/lib/flota.ts`).
- «Reportar camión no disponible»: el proveedor avisa que no puede salir (falla, mantención suya, documentos u otro).
  El camión pasa a «No disponible» y deja de ofrecerse para rutas. No se reporta un camión con una ruta en curso.
  «Marcar disponible» lo devuelve. Sin taller ni costos. Reglas en `src/lib/disponibilidad.ts`.
- «Renovar» guarda la nueva fecha de un documento cuando el proveedor entrega el nuevo (debe ser futura).
- En Gestión de flota el estado del camión se deduce de las rutas; el formulario ya no tiene selector de estado.
- Personal (`/personal`): conductores con alta, edición y activar/desactivar. Un conductor inactivo no se asigna a
  camiones ni a rutas nuevas (y suelta su camión); no se desactiva con una ruta abierta ni se cambia su nombre (las rutas
  lo guardan por nombre). Los bodegueros se muestran de solo lectura: se crean, desactivan y editan en Registro de usuarios.

(Resuelto: las rutas guardan `conductor_id` y Personal es de consulta. Ver «Rutas, personal y flota contra la API».)
Si se quiere filtrar o resumir por proveedor (por ejemplo, documentos por transportista), aún no existe.

## Avisos a los proveedores

- Cada camión pertenece a un proveedor (`proveedorId`) con persona de contacto, correo y teléfono. Se administran en
  «Disponibilidad y documentos», sección «Proveedores y avisos» (`src/pages/disponibilidad/SeccionProveedores.tsx`).
  Los contactos de ejemplo (`src/data/proveedores.ts`) son inventados: hay que cargar los reales.
- «Avisar» arma un mensaje con los documentos vencidos o por vencer de los camiones de ese proveedor y abre el correo
  (`mailto:`) o WhatsApp (`wa.me`) con el texto listo; también se puede copiar. La web NO envía nada: deja constancia de
  cuándo se abrió el aviso («Último aviso»), pero no puede confirmar que se haya enviado. Lógica en `src/lib/avisos.ts`.
- Un proveedor sin documentos por renovar no se puede avisar. Si falta su correo o su teléfono, ese botón queda inactivo.

Pendiente: el aviso automático (por ejemplo a 30 y 7 días del vencimiento y el día que vence) solo lo puede hacer el
servidor. Habría que pedirle al backend un endpoint de avisos; la web ya tiene los datos de contacto y el mensaje.
El registro de avisos está en memoria como el resto de los datos simulados.

## Zoom de camiones (módulo `zoom-camiones`)

- Ficha por camión que reúne datos de varios módulos: estado, conductor, proveedor y último aviso, ruta actual con
  sus paradas, bultos asignados y entregados hoy, documentos con su plazo, historial de disponibilidad y rutas
  anteriores. `/zoom-camiones` lista los camiones con búsqueda por patente o proveedor y filtro por estado;
  `/zoom-camiones/:id` es la ficha. Todo se arma en `src/lib/zoom.ts` a partir de los servicios que ya existen.
- En Gestión de flota la patente enlaza a la ficha, solo para quien tiene este módulo asignado.
- No tiene ubicación en vivo: el proyecto no tiene GPS ni datos de posición.

Pendiente: las «entregas de hoy» vienen del módulo de monitoreo, que tiene datos fijos de ejemplo, así que sus
totales no siempre coinciden con los bultos de la ruta (por ejemplo 18 asignados en la ruta y 24 en monitoreo).

## Ventas desde un archivo y patente

- «Cargar Excel / CSV» en Nueva venta ya no rellena el formulario: muestra solo el listado de las ventas del archivo
  (una fila por folio; una fila sin folio sigue en la venta anterior) con un botón «Procesar». Procesar registra las
  ventas listas; las que tienen errores (falta el cliente, la dirección, una comuna del catálogo, una fecha de
  despacho válida, o una fila con error) no se procesan y muestran qué les falta. Componente:
  `src/pages/ventas/ImportacionVentas.tsx`; lectura y reglas en `src/lib/importarVenta.ts`.
- (Reemplazado el 21-10-2026: ver «Ventas contra la API». Ya no hay opciones de despacho, cupos ni recargo.)
- La patente salió de la venta, de la orden de transporte, del formulario y de la plantilla: el conductor elegirá su
  camión cuando inicie sesión. Una columna «patente» en un archivo se ignora y se avisa.

Pendiente: esa selección de camión al iniciar sesión todavía no existe. Hoy la asignación conductor-camión se hace en
Gestión de flota. Falta definir cómo se liga la sesión del conductor con un conductor de Personal y qué pasa si el
camión ya está tomado por otro.

## Menú de acciones desplegable

- `MenuAcciones` (`src/components/ui/MenuAcciones.tsx`): botón «Acciones ▾» que despliega las opciones de una fila. Se
  usa en Registro de usuarios (Ver, Modificar, Activar o Desactivar). El menú se dibuja en el `<body>` para que la tabla
  no lo recorte, se abre hacia arriba si abajo no cabe, sigue pegado a su botón al desplazarse, y se cierra con clic
  fuera o Escape. Funciona con teclado (flechas, Inicio y Fin). Las demás tablas siguen con botones sueltos.

## Módulos como etiquetas

- En Roles y en el detalle de usuario los módulos se muestran como etiquetas (`src/pages/auth/ChipsModulos.tsx`), en el
  mismo orden que el menú lateral (`ordenarIdsModulos`, `ORDEN_AREAS` en `src/routes/modulos.ts`). En la tabla de roles se
  ven tres y el resto se despliega con «+N más»; el detalle del usuario los muestra todos. Un módulo que la API guarda
  pero la web no conoce (por ejemplo «facturacion») sale con borde punteado.

## Etiquetas para listas cortas (roles y módulos)

- `ChipsLista` (`src/components/ui/ChipsLista.tsx`) muestra una lista como etiquetas con «+N» para el resto, en lugar
  de un texto largo separado por comas. Tiene dos modos: `en_linea` («+N más» despliega en el mismo lugar; tablas y
  fichas) y `flotante` («+N» abre un panel sobre la página; para la barra superior). `ChipsModulos` es el caso de
  los módulos.
- Los roles de una persona usan `ChipsLista` en la barra superior, el panel de inicio, el listado y el detalle de
  usuarios y Mi cuenta. Se quitó `etiquetaRolesUsuario`. Para listar algo parecido en una pantalla nueva, usar
  `ChipsLista` y no unir textos con comas.
- `useFlotante` (`src/components/ui/useFlotante.ts`) es la lógica compartida de los paneles que flotan junto a un botón
  (menú de acciones y panel de roles): posición, apertura hacia arriba si no cabe, y cierre con clic fuera o Escape.

## Nueva venta: la carga por archivo es lo principal

- `/ventas/nueva` ya no muestra el formulario al entrar. Parte con una explicación de la carga por Excel o CSV y tres
  botones: «Cargar Excel / CSV» (principal), «Descargar plantilla» y «Crear venta manual».
- «Crear venta manual» abre el formulario de siempre; «Cancelar» (junto a «Registrar venta») vuelve al inicio. El botón
  se oculta mientras el formulario o el listado de un archivo están abiertos. Cargar un archivo muestra el listado con
  «Procesar» (ver la sección «Ventas desde un archivo y patente»).

## Nueva venta: pantalla de inicio con historial de cargas

- `/ventas/nueva` parte con una zona para arrastrar o seleccionar el archivo (Excel o CSV), una tarjeta con las columnas
  del archivo (obligatorias: producto y bultos; para procesar la venta: cliente, dirección, comuna y fecha de despacho), una
  tarjeta «¿Solo una venta?» con «Crear venta manual», y la tabla «Últimas cargas». Pantalla: `src/pages/ventas/InicioVentas.tsx`.
- Cada archivo que se carga queda en el historial (`src/services/cargas.service.ts`, en memoria como el resto de los datos
  simulados) con su estado: Procesada (todas sus ventas registradas; botón «Ver detalle»), Con errores (alguna venta tiene
  errores o falló; «Revisar») o Pendiente («Continuar»). Los botones reabren el listado del archivo con «Procesar». Se ven las
  3 últimas y «Ver todas» muestra el resto. Lógica y pruebas en `src/lib/cargasVentas.ts`.
- «Productos» cuenta las líneas de producto válidas del archivo. Si se sueltan varios archivos a la vez se carga el primero y
  el listado lo avisa. «Volver a cargas» cierra el listado sin perder el archivo: queda en el historial.
- El historial se pierde al recargar la página; cuando exista API habrá que guardarlo en el servidor.

## Comunas: el catálogo sale de la API

- La comuna de destino sale de `GET /v2/comunas` (`src/api/comunas.ts`, sin filtro de región), no de una
  lista del código. `src/data/comunas.ts` se borró y no hay respaldo: si el endpoint falla, Nueva venta muestra el error con
  «Reintentar» y no deja cargar archivos ni crear ventas.
- Se pide al entrar a la pantalla y queda en memoria durante la sesión (`listarComunas`, en `catalogos.service.ts`); no se
  pide por fila del archivo. Lo usan el selector del formulario manual, la validación de la carga (`importarVenta.ts`),
  la zona de cada venta (`cargas.service.ts`) y las paradas de Rutas.
- Se compara por `clave` con la misma normalización de la base (`claveComuna` en `src/lib/comunas.ts`): sin tildes, sin
  mayúsculas, sin espacios sobrantes. No hay otra normalización.
- La zona de la venta la decide la base según la comuna. La columna `zona` del archivo se ignora (con un aviso).
  `ZONA_POR_NOMBRE` solo traduce el nombre de la zona a la clave con que se agrupan las rutas; no se usa para precios.
- Pendiente de verificar con sesión real: probé con la API simulada en el navegador (150 ventas, 15 comunas, todas Listas),
  porque el endpoint pide token y no tenía credenciales.

## Avisos de negocio (campana)

- La campana de la barra superior (`src/components/layout/BotonAvisos.tsx`) reúne lo que está esperando que la persona haga algo,
  según los módulos que tiene. Cada aviso es una tarjeta, agrupada por área y con color según gravedad: rojo crítico, naranja
  urgente, amarillo aviso. El número toma el color del más grave. Al tocar una tarjeta se va directo a resolverla.
- Las reglas son una función pura con pruebas: `construirAvisos` en `src/lib/avisosNegocio.ts`; los datos los junta
  `src/services/avisos.service.ts` (solo pide lo que necesitan los módulos de la persona; si algo falla, el resto se muestra).
  Se recalcula al cambiar de pantalla, al abrir el popup y cada minuto.
- Qué avisa a quién (módulo → aviso):
  - `ventas`: tus ventas que esperan orden de transporte.
  - `ordenes` (despacho): ventas sin orden, órdenes sin despachar a bodega, órdenes sin bodeguero.
  - `bodega`: si es bodeguero, sus órdenes una por una (nueva, «3 de 5 bultos cargados», «por confirmar»); si no, el conjunto.
  - `rutas`: órdenes sin ruta (urgente si ya están cargadas, porque sin ruta no se confirma la carga).
  - `monitoreo`: camiones que entregaron todo y falta cerrar, entregas fallidas, observaciones del camión.
  - `flota`/`mantenimiento`: documentos vencidos o por vencer, camiones no disponibles (regreso vencido o sin fecha), proveedores
    sin avisar o sin respuesta tras 3 días. Cada documento lleva a «Renovar» (o a editar el camión si solo tiene `flota`).
- Umbrales (constantes en `avisosNegocio.ts`): algo esperando 8 horas pasa a urgente y 24 horas a crítico; documentos: vencido
  crítico, ≤7 días urgente, ≤30 días aviso; 7 días sin fecha de regreso de un camión es urgente.
- Visto y descartado (`src/lib/avisosEstado.ts`, con pruebas): al tocar una tarjeta queda «Visto» (se atenúa y deja de sumar al
  contador de la campana, pero sigue en la lista); «Descartar» la saca de la lista y «Restaurar N descartados» la devuelve. Las
  marcas se guardan en `localStorage` por persona (`vialnex.avisos.<id>`), no en la API: no cruzan de navegador ni de equipo, y se
  olvidan a los 30 días. Un aviso marcado vuelve a salir si sube de gravedad o cambia su título (la cantidad); el paso del tiempo
  no lo reabre. Es una preferencia de la persona: no resuelve el aviso, que sigue existiendo mientras la causa siga.
- Límites: son avisos calculados, no mensajes entre personas. No existe todavía un paso de aprobación en
  el negocio; lo más parecido que se avisa es lo que falta confirmar (carga) o cerrar (servicio). Monitoreo usa datos simulados.

## Dos dashboards: general y operativo

- «Dashboard general» (módulo `dashboard`, el id de siempre; solo cambió el nombre que se ve) incluye la facturación. «Dashboard
  operativo» (módulo `dashboard-operativo`, `/dashboard/operativo`) es el mismo tablero sin la tarjeta de facturación ni el gráfico
  «Facturación por zona». Misma pantalla (`src/pages/dashboard/Dashboard.tsx`) con la prop `variante`.
- Una tarjeta del tablero es enlace solo si la persona tiene el módulo al que lleva; si no, se muestra sin enlace.
- Reparto sugerido: general → administrador y consulta_dashboard (gerencia); operativo → jefe_flota y despachador. Se asigna en la pantalla
  Roles (los roles ya creados no tienen el módulo nuevo hasta que se les marque). 
- Ojo: es una restricción de pantalla. Cuando haya API real, el endpoint de ingresos debe exigir su propio permiso; hoy la web
  trae las ventas con sus totales aunque no las dibuje.

## Ventas contra la API (21-10-2026, según `PROMPT_WEB_VENTAS.md`)

La venta ya no vive en el navegador: se guarda en la base y el precio lo calcula la base. La web no calcula ningún precio,
ni para previsualizar.

- Borrado: `src/lib/tarifa.ts` (y su prueba), `src/data/tarifas.ts`, los tipos de tarifa, los cupos simulados
  (`data/cupos.ts`, `cupos.service.ts`), el catálogo de productos simulado (`data/productos.ts`) y `CONDUCTORES_INICIALES`
  (Personal parte vacío). Los usuarios demo y `data/comunas.ts` ya no existían.
- Llamadas en `src/api/ventas.ts` y `src/api/ordenes.ts`. `ErrorApi` ahora trae `codigo` y el cuerpo del error.
- Venta manual (`VentaManual.tsx`): `POST /v2/ventas` con los campos del contrato, sin precio. Al registrar muestra el
  `precioUnitario` de cada línea y el `neto` que devolvió la API.
- Carga por archivo: las filas con el mismo folio se agrupan en una venta y se mandan juntas a `POST /v2/ventas/carga`.
  La pantalla muestra «Registradas» (con su neto) y «Rechazadas» (con el motivo). «Corregir» abre la venta para editarla y
  «Reenviar» manda solo las rechazadas y las que nunca se enviaron; las registradas no se reenvían nunca. Si la llamada
  completa falla, ninguna queda marcada como registrada. Lógica pura en `lib/importarVenta.ts` y `lib/cargasVentas.ts`.
- Una comuna que no está en el catálogo solo se avisa (ámbar) y se envía igual: la rechaza la API con `COMUNA_NO_EXISTE`.
  El combo de comuna (`ComboComuna.tsx`) busca por `clave` y muestra `nombre`.
- Mensajes por `codigo` en `lib/erroresVenta.ts`. `SIN_TARIFA` se marca como problema de configuración (avisar a quien
  administra tarifas), distinto de `SIN_TRAMO` (corregir el producto). Un 403 muestra el texto de la API tal cual.
- Listado (`GET /v2/ventas`, con `?estado=` y `?cliente=`), despacho (`?sin_orden=true`) y campana de avisos usan la API.
  Dashboard suma los `neto` que manda la API.
- Generar orden: `POST /v2/ordenes { venta_id }`, desde Despacho o desde el detalle de la venta (botón visible solo con el
  módulo `ordenes`; quien bloquea es la API).

Los pendientes de esta sección se resolvieron en «Órdenes y bodega contra la API».

## Órdenes y bodega contra la API (21-10-2026, según `PROMPT_WEB_ORDENES.md`)

Los endpoints ya existían (los usa la app móvil). Las formas exactas de cuerpos y respuestas se tomaron del código de la
API (`vialnex-api.zip`, carpetas `ventas/` y `ordenes2/`), no se supusieron.

- Detalle de venta: `GET /v2/ventas/:id`, se abre directo por URL.
- Corregido un error del trabajo anterior: en `GET /v2/ventas` el campo `lineas` es la cantidad de líneas (un número), el
  cliente es texto y el RUT va aparte. El detalle trae el cliente como objeto y las líneas como arreglo. Los dos casos
  están probados en `src/api/normalizadores.test.ts`.
- Órdenes: `GET /v2/ordenes` (listado con avance, camión y bodeguero), `GET /v2/ordenes/:id` (guías con destino y
  posiciones con su código de barras) y `GET /v2/ordenes/:id/eventos` (bitácora de carga en el detalle). Ya no hay
  copia en memoria: tras recargar, la orden sigue en «Órdenes» y la venta deja de estar pendiente.
- Generar orden (`POST /v2/ordenes`): se muestran las etiquetas que devuelve la API y se pueden imprimir
  (`pages/ordenes/EtiquetasOrden.tsx`, abre una ventana solo con las etiquetas). El código EAN-13 se dibuja en SVG
  (`lib/codigoBarras.ts`); un código que no sea EAN-13 se muestra como texto. También desde el detalle de la orden.
- Una posición es una línea de la venta (con `cantidad_bultos`), no un bulto: así lo arma la API.
- Asignación: ver «Bodegueros y reparto de órdenes». `lib/bodega.ts` ya no calcula a quién le toca; solo muestra la carga
  de cada bodeguero según lo que guarda la API.
- Bodega (`pages/bodega/CargaOrden.tsx`): elegir camión (`GET /v2/vehiculos` y `POST .../vehiculo`), escanear
  (`POST .../escanear`, el campo recibe el lector de códigos), incidencia sin stock o dañada (`POST .../incidencia`) y
  confirmar (`POST .../confirmar`; completa o parcial lo decide la API). Muestra el avance y la ocupación del camión que
  devuelve cada operación. Ya no existe el paso «Despachar a bodega»: la orden nace en bodega.
- Errores de bodega por `codigo` en `lib/erroresApi.ts` (antes `erroresVenta.ts`).
- La API exige el RUT del cliente para registrar una venta (`CLIENTE_NO_EXISTE` si falta): la carga por archivo lo avisa.
- Campana: los avisos de despacho, bodega y rutas usan las órdenes de la API (bodeguero asignado, avance). Como el listado
  de ventas no trae la fecha de registro, el aviso de ventas sin orden dice cuándo se despacha la más próxima, en vez de
  cuánto lleva esperando.
- El vendedor de la venta sí viene en el listado (`vendedor.id`), así que el aviso «tus ventas esperan orden» funciona.
  La API también acepta `?mias=true`.

Pendiente (no se inventó nada):

- (Resueltos el 21-10-2026 en la sección siguiente: rutas, Personal y la foto de la incidencia.)
- La API no devuelve el folio como campo: lo guarda en `observaciones` («Folio de origen: …»), que el detalle muestra.
- Falta probar los criterios 1 a 4 de `PROMPT_WEB_ORDENES.md` con sesión real. La asignación solo funciona con un
  usuario administrador.

## Rutas, personal y flota contra la API (21-10-2026, según `PROMPT_WEB_RUTAS.md`)

Formas tomadas del código de la API (`vialnex-api.zip` de las 17:13, carpetas `rutas/`, `personal/`, `archivos/`).

- Rutas (`pages/rutas/Rutas.tsx`): listado de `GET /v2/rutas` (abiertas por omisión, filtro por estado y fecha) y «Nueva
  ruta»: fecha, camión, conductor y el recorrido. Las órdenes sin ruta se agregan al recorrido y se ordenan con ↑ ↓
  (`lib/recorrido.ts`); el arreglo va tal cual a `POST /v2/rutas` y así quedan las paradas. Al crear se abre el detalle.
- Detalle (`/rutas/:id`, `pages/rutas/DetalleRuta.tsx`): paradas en orden de `secuencia` con su resultado. `resuelta` y
  `entregada` se muestran por separado («Pendiente», «Entregada», «No entregada»): una parada resuelta puede ser una entrega
  fallida. Desde ahí se agrega una orden al final (`POST /v2/rutas/:id/ordenes`) y se cierra (`POST /v2/rutas/:id/cerrar`;
  el permiso lo decide la base).
- Se ofrecen los camiones operativos sin ruta abierta y solo los conductores con `disponible` y `puedeEntrar` (los calcula
  la API). `conductor_id` es el `id` de `GET /v2/personal`: la ficha de personal, no la cuenta.
- Borrado: rutas en memoria (`data/rutas.ts`, `lib/rutas.ts`, `crearRuta` local), el cambio de ruta entre rutas y sus motivos
  (no tiene endpoint), `CONDUCTORES`, la asignación conductor–camión de Flota y el alta y edición de conductores. Las rutas
  guardan `conductor_id`. El conductor de un camión es el de su ruta abierta.
- Dos id por persona en `GET /v2/personal` (corregido el 23-10-2026; antes el prompt decía que `conductor_id` era el id de
  usuario): `id` es la ficha (rutas) y `usuarioId` la cuenta (asignar órdenes, `asignadaA`, `?asignada_a=`, Registro de
  usuarios). `listarBodegueros` devuelve el `usuarioId` como `id` y omite fichas sin cuenta.
- Personal (`pages/personal/Personal.tsx`): consulta de `GET /v2/personal` (conductores y bodegueros, por `?rol=`), con
  ruta abierta y disponibilidad; marca «Sin cuenta» y «No puede entrar». Los cambios se hacen en Registro de usuarios (el nombre enlaza ahí si se tiene el módulo).
- Foto de la incidencia «dañada»: selector de archivo que sube a `POST /v2/archivos`; la `url` devuelta va como
  `evidencia_url`. 413 se muestra como «pasa de 8 MB». La URL es relativa al servidor: para mostrarla se usa
  `urlDelServidor` (`api/cliente.ts`). La bitácora de la orden enlaza a la foto.
- Camiones: el listado y los selectores usan `GET /v2/vehiculos` y su `etiqueta`. El proveedor y los documentos siguen
  simulados («ficha» por patente en `data/flota.ts`, editable en Flota, en memoria). Un camión sin ficha aparece
  «Sin datos». La patente y la capacidad no se editan en la web.
- Disponibilidad: los registros simulados de ejemplo se borraron porque apuntaban a ids de camiones inventados.
- Dashboard: «Rutas abiertas: paradas con resultado» reemplaza la ocupación en bultos (las rutas de la API no tienen
  capacidad en bultos).

Error de la API que impide el criterio 3 (está en la API, no en la web):

- `PlanificacionService.traducir()` (`api/src/rutas/planificacion.service.ts`) devuelve el objeto de `conCodigo(...)` y se
  hace `throw` de ese objeto, sin envolverlo en una `HttpException`. NestJS lo trata como error desconocido y responde
  **500 «Internal server error»**, sin `codigo`. Así, `ORDEN_YA_EN_RUTA`, `SIN_RUTA`, `ORDEN_NO_EXISTE`, `RUTA_NO_INICIADA`
  y `SIN_PERMISO` de rutas nunca llegan a la web. Arreglo sugerido: `throw new HttpException(this.traducir(e),
  this.traducir(e).statusCode)` (o devolver ya la excepción). La web ya muestra los mensajes de esos códigos cuando lleguen.
- `PARADAS_PENDIENTES` solo lo emite el lado móvil (`terminar`); al cerrar desde la web, la base respondería con otro texto
  que hoy cae en el mismo 500.

Sigue simulado (sin tablas ni endpoints): documentos y disponibilidad de camiones, proveedores y sus contactos,
monitoreo, historial de cargas de archivos y avisos automáticos a proveedores.

Falta probar con sesión real los criterios 1, 2, 4 y 5 de `PROMPT_WEB_RUTAS.md`.


## Ficha de personal y camión habitual (23-10-2026, según `PROMPT_WEB_PERSONAL.md`)

- La ficha de operación se crea **dentro del alta de usuario** (`pages/auth/CreacionUsuario.tsx`), no en una pantalla
  aparte. La sección «Ficha de operación» aparece al marcar un rol con `perfilMovil` (bodega o transporte, los que
  admite `roles.perfil_movil`): cargo (obligatorio, lo exige la base), licencia y vencimiento, y el camión habitual si el
  perfil es `transporte` (`PERFIL_CONDUCTOR` en `services/personal.service.ts`; es el valor del perfil, no un nombre de
  rol). Si la cuenta ya tiene ficha se muestra siempre, con «Ficha activa». El nombre y el RUT no se piden: la API los
  copia de la cuenta.
- Al guardar: primero la cuenta (`POST`/`PUT /v2/usuarios`) y después la ficha (`guardarFicha`): `POST /v2/personal` si
  no tiene, `PUT /v2/personal/:id` si tiene. El PUT reemplaza licencia, vencimiento y camión habitual (null los borra),
  por eso se manda la ficha completa y el botón espera a que la ficha cargue. Sin rol de conductor se manda el
  habitual en null.
- 409 `PERSONAL_YA_EXISTE` no se muestra: se busca la ficha y se modifica, conservando su `activo`.
- Sin la petición 24 en la base: el PUT con camión habitual responde 422 y el servicio reintenta sin él; el POST lo
  ignora en silencio y el servicio lo detecta. En los dos casos la ficha queda y se avisa en ámbar.
- Si la cuenta se guardó y la ficha no: al crear, el aviso sale en el listado («Complétala en Modificar usuario»); al
  editar, el formulario se queda con el error para reintentar.
- No hay filtro por cuenta en `GET /v2/personal`: `obtenerFichaDeUsuario` busca por `usuarioId` en `?todos=true`.
- El detalle del usuario muestra la ficha, y avisa en ámbar si tiene un rol de operación y no tiene ficha.
- Rutas: al elegir conductor se propone su `vehiculoHabitual` si está entre los camiones libres; si no, el camión queda
  como estaba. El habitual no se muestra en ninguna otra pantalla (el camión que lleva es el de su ruta) y no hay
  pantalla de asignación conductor–camión.
- Personal: columna «Cargo y licencia», tarjeta «No pueden entrar a la app». La columna de estado decía «Cuenta» pero
  mostraba el `activo` de la ficha; ahora dice «Ficha activa/inactiva» y aparte «Cuenta desactivada: no puede entrar».
- Criterio 3 (que `rutas.conductor_id` sea el id de la ficha) se comprueba en la base, no desde la web.

## Ubicación en vivo (27-10-2026): lado web, con datos simulados

- Mapa con la última posición de cada camión con ruta en curso: tarjeta «Ubicación en vivo» en Monitoreo y en la ficha del
  camión (solo si su ruta está «en ruta»). Monitoreo suma la columna «Última señal». Leaflet con tiles de OpenStreetMap (sin clave; CARTO Voyager ya exige API key). Antes de producción conviene un proveedor con plan propio; se
  carga aparte (`React.lazy`) para no engordar el resto de la web. Componentes en `src/components/mapa/`.
- Se consulta cada 15 s (`src/hooks/useUbicaciones.ts`, no consulta con la pestaña oculta). Más de 5 minutos sin una posición nueva
  se marca «Sin señal» en ámbar (`MINUTOS_SIN_SENAL` en `src/lib/ubicacion.ts`, con pruebas). El zoom que elige la persona no se
  pierde en cada actualización: el mapa solo se encuadra la primera vez.
- SIMULADO: `src/services/ubicacion.service.ts` inventa posiciones (tres camiones dando vueltas en Santiago, uno «sin señal») y la
  tarjeta lo rotula. Falta todo lo demás: la app móvil no envía su posición ni la API tiene tabla o endpoints. La forma que debe
  entregar la API ya está en `src/types/ubicacion.ts` (`GET /v2/rutas/ubicaciones`, última posición por camión con ruta abierta,
  con permiso del módulo `monitoreo`). Cuando exista, se reemplaza el cuerpo de `listarUbicaciones` y se borra `UBICACION_SIMULADA`.
- Sin hacer en la web: el rastro recorrido de la ruta, las paradas sobre el mapa y «llegó a la parada».
- Prueba con un celular (probada el 27-10-2026 con Chrome de Android): `npm run dev:celular` y abrir `http://<IP del PC>:5173/dev/emisor`
  en el celular; en Chrome hay que activar `chrome://flags/#unsafely-treat-insecure-origin-as-secure` con ese mismo origen, porque
  el GPS del navegador exige https. El puente está en `vite.config.ts` (solo desarrollo, una posición en memoria) y la web la prefiere a
  las simuladas; la tarjeta dice «Prueba». Ojo: dos servidores de Vite a la vez en el 5173 (uno con `--host` y otro sin) guardan cada
  uno su propia posición, y `localhost` puede responderlo el equivocado.
- Formato de Monitoreo (27-10-2026): «Ubicación en vivo» ahora es lista + mapa (`src/components/mapa/UbicacionEnVivo.tsx`): filtros por estado con
  contador (Todos, En ruta, Sin señal, En bodega), lista de camiones con conductor, avance y última señal, buscador sobre el mapa, ficha del
  camión elegido (entregas, próxima parada, velocidad, última señal, «Ver ruta completa» si tiene el módulo `rutas`) y leyenda. Es el mismo
  `MapaCamiones` de Leaflet con tres opciones nuevas: `seleccionada`, `onSeleccionar` y `conGlobo`. La lógica (estado de cada camión, filtro y
  búsqueda) está en `src/lib/ubicacion.ts`, con pruebas. La ficha del camión en Zoom sigue con el mapa solo (`TarjetaUbicacion`).
- No se incluyó, a propósito, lo que hoy no hay de dónde sacar: «Detenido» con minutos (hace falta el historial de posiciones, el
  `recorrido` de `PROMPT_API_UBICACION.md`), «Llega en» y «Fin estimado» (no hay hora estimada), «Llamar» (la ficha de personal no trae
  teléfono en esta pantalla) y «Reasignar» (no hay endpoint). «Con atraso» de la franja de arriba tampoco: no hay definición ni dato.

## Dashboard con gráficos y rutas cerradas aparte (31-10-2026)

- Las tarjetas de arriba llevan ícono y un gráfico chico (anillo de avance o columnas de 7 días). Hay una tarjeta nueva,
  «Rutas cerradas» (cierres de los últimos 7 días), que lleva a `/dashboard/rutas-cerradas` (o `/dashboard/operativo/rutas-cerradas`,
  con el permiso del dashboard operativo). Esa página tiene un filtro de fechas (desde/hasta y atajos Hoy, 7 días, 30 días), un anillo
  de paradas con resultado, las columnas de cierres por día y la lista con fotos, firmas y notas (`RutasCerradas.tsx`, ya sin el tope de 10).
- En el dashboard, la lista se cambió por un gráfico de cierres de los últimos 14 días con el enlace «Ver la lista».
- Ventas por estado es una dona (registrada en naranja, confirmada en verde, anulada en gris; un estado nuevo de la API va en gris
  oscuro). Avance por camión son anillos; rutas abiertas y facturación por zona, barras finas (`Medidor`).
- Los gráficos están en `src/components/ui/Graficos.tsx` (SVG + Tailwind, sin librería). El filtro de fechas filtra en el navegador
  sobre `GET /v2/rutas?estado=cerrada`: si las rutas cerradas llegan a ser miles, conviene que la API acepte `desde`/`hasta`.
