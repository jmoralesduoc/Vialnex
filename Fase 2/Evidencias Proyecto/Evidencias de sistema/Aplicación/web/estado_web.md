# vialNex · Web: estado al 07-11-2026

Interfaz web de vialNex (React 19 + Vite + TypeScript + Tailwind). Publicada en https://vialnex.app; usa la
API en `https://api.vialnex.app/api`. El backend (NestJS + PostgreSQL) y la app móvil son proyectos aparte.

## Cómo levantarla

```bash
npm install
cp .env.example .env      # poner VITE_API_URL y VITE_API_KEY
npm run dev               # desarrollo
npm test                  # 184 pruebas (Vitest), todas pasan
npm run build             # compila a dist/
```

Para publicar: `deploy-vialnex.ps1` compila, sube por SSH al servidor y lo publica con Nginx. Antes de cada
publicación respalda la versión anterior. Pide la clave SSH y la de `sudo`, así que se corre a mano. Antes de
correrlo hay que cerrar cualquier `npm run dev` o `vitest` abierto: el script hace `npm ci`, y Windows no deja
borrar `node_modules` si algún proceso lo está usando.

## Reglas del proyecto

- **La API bloquea; la web solo avisa.** Las reglas de negocio (permisos, estados, capacidades) las aplica la
  base o la API. La web solo comprueba que lo obligatorio no venga vacío y muestra avisos, sin bloquear.
- **No hay listas de roles en el código.** Lo que ve cada usuario sale de los `modulos` que trae su sesión.
- Los mensajes de error se arman según el `codigo` que manda la API, no según la redacción
  (`src/lib/erroresApi.ts`). Ojo: en rutas, la API manda `SIN_RUTA` con 422 para *cualquier* rechazo de la
  base. En ese caso la web muestra el texto que manda la API, y no «Esa ruta no existe».
- Colores con tokens que cambian en modo oscuro (`text-ink`, `bg-surface`, `bg-bg`, `border-border`,
  `text-link`). Los colores de estado llevan su variante `dark:`.

## Módulos

| Módulo | Ruta | Datos |
|---|---|---|
| Registro de usuarios y Roles | `/usuarios`, `/usuarios/roles` | API |
| Interfaz de venta (manual y por Excel/CSV) | `/ventas` | API |
| Orden de transporte | `/ordenes` | API |
| Bodega y carga | `/bodega` | API |
| Ruta y cambio de ruta | `/rutas` | API |
| Personal (fichas de operación) | `/personal` | API |
| Gestión de flota | `/flota` | Mixto: patente y capacidad de la API; proveedor y vencimientos **simulados** |
| Disponibilidad y documentos | `/mantenimiento` | **Simulado** (en memoria) |
| Zoom de camiones | `/zoom-camiones` | Mixto (monitoreo desde la API; flota mixta) |
| Monitoreo y cierre | `/monitoreo` | API (rutas y órdenes). Ubicación: **sin API todavía**, el mapa no muestra posiciones |
| Dashboard general y operativo | `/dashboard`, `/dashboard/operativo` | Mixto (ver abajo) |

«Simulado» quiere decir que los datos están en `src/data/` o en memoria y se pierden al recargar la página.
Para pasarlos a la API hay que cambiar solo el servicio en `src/services/`; las pantallas no cambian.

**Dashboard:** las ventas, las rutas abiertas, las rutas cerradas y lo que viene de monitoreo («Bultos en paradas
entregadas», «entregas fallidas hoy», «Avance de entregas por camión») salen de la API. Lo que sigue simulado es
lo de flota: proveedor y vencimientos de documentos.

**Monitoreo, cómo se calcula** (`src/lib/monitoreo.ts`, pruebas en `monitoreo.test.ts`):

- Estado del camión: ruta `en_ruta` con paradas sin resultado → «en ruta»; ruta `en_ruta` con todas las paradas
  resueltas → «entregado» (falta que despacho la cierre; es lo que alimenta el aviso «Por cerrar»); ruta
  `planificada` → «en bodega»; órdenes `en_bodega` o `carga_parcial` sin ruta → «en bodega», con «Sin ruta». Las
  rutas cerradas no aparecen en la lista.
- «Bultos en paradas entregadas» suma los bultos de las órdenes con todas sus paradas entregadas. Es una
  aproximación: una entrega parcial cuenta la orden completa. Por eso no dice «bultos entregados».
- «Entregas fallidas hoy» cuenta por la fecha de la entrega (`entrega.ocurridoEn`), incluidas las rutas cerradas
  con fecha de hoy o de ayer. Una ruta de hace dos días o más que se cierra hoy con una fallida de hoy no se cuenta.
- Observaciones: los motivos de las paradas no entregadas («1 no entregada · Cliente ausente»).
- Zona: la de la comuna de la primera parada; vacía si no se reconoce.
- Llamadas: `GET /v2/rutas` (abiertas y cerradas), `GET /v2/ordenes` (sin salir), y por cada ruta su detalle;
  por cada ruta en curso, sus órdenes (`?ruta_id=`). En paralelo, y una sola lectura compartida durante 5
  segundos para que la lista y el resumen digan lo mismo.

## Cambios recientes (30 y 31-10-2026)

1. **Nueva ruta solo pide fecha y recorrido.** El camión es el de la carga en bodega de las órdenes
   (`vehiculoCarga`). El conductor es el que tiene ese camión como «camión habitual» en su ficha. La web avisa
   si las órdenes van en camiones distintos, si alguna no tiene camión o no tiene la carga confirmada, si el
   camión ya tiene una ruta abierta o si su conductor no está disponible. — listo
2. **Detalle de usuario muestra el «Camión asignado»** (el camión habitual de la ficha). — listo
3. **Error real al crear una ruta** en lugar de «Esa ruta no existe». — listo
4. **Bodega: botón «Corregir»** en las posiciones ya marcadas (cargada, sin stock o dañada). Pide una nota y
   devuelve la posición a pendiente. — web publicada; la API (`POST /v2/ordenes/:id/posiciones/:posicionId/revertir`)
   está desplegada desde el 31-10. Para que funcione falta solo que el script 26 esté aplicado en la base (sin confirmar).
5. **Dashboard: caja «Rutas cerradas: fotos, firmas y notas»** con las 10 últimas rutas cerradas y la
   evidencia de cada parada. — listo: web publicada y campo `entrega` desplegado en la API desde el 31-10.

**Publicación del 07-11-2026, 10:21** (versión `20261107-102143`): verificado que https://vialnex.app sirve
`index-BN47gnLS.js`, el mismo bundle del build local, y que contiene la caja «Rutas cerradas» y el botón
«Corregir». Sin verificar con sesión iniciada: que la caja muestre datos y que el botón aparezca en OT-18.

## Cambios del 07-11-2026 (sin publicar todavía)

1. **Monitoreo desde la API.** `src/services/monitoreo.service.ts` mantiene su firma y lee rutas y órdenes;
   el cálculo está en `src/lib/monitoreo.ts`. Se borró `src/data/monitoreo.ts`: desaparecen BBCR-45, DKRT-88 y
   los demás camiones inventados del dashboard, Monitoreo, Panel y Zoom de camiones.
2. **Monitoreo ya no se queda en «Cargando…»** si la API falla: muestra el error. Sin camiones en ruta dice
   «No hay camiones en ruta en este momento», en gris.
3. **Rótulo «Bultos en paradas entregadas»** en lugar de «Bultos entregados» (Monitoreo, dashboard y detalle del
   camión), porque el número cuenta órdenes completas.
4. **El mapa de ubicación no muestra posiciones** mientras no haya API de GPS. Antes mostraba tres recorridos de
   ejemplo con patentes inventadas; ahora los camiones en ruta aparecen «sin señal» y la tarjeta dice «Sin GPS
   todavía». El celular de prueba en desarrollo (`npm run dev:celular`) sigue funcionando.
5. **Refresco automático en Monitoreo y en el dashboard**, cada `MS_REFRESCO_AUTOMATICO` (60 s, en
   `src/lib/refresco.ts`; es el único lugar donde se cambia). Se pausa con la pestaña oculta y refresca al volver
   (salvo que el último haya empezado hace menos de 10 s). Nunca encima dos cargas: si la anterior sigue en
   vuelo, se salta el ciclo. «Cargando…» solo en la primera carga; después los datos se reemplazan en su lugar.
   Si un refresco falla quedan los datos anteriores con un aviso en ámbar, y arriba a la derecha se ve
   «Actualizado hace 12 s». Lógica en `src/hooks/useRefrescoAutomatico.ts`.
6. **Caché de rutas cerradas.** `obtenerRuta` (en `rutas.service.ts`) guarda el detalle de una ruta cerrada
   mientras dure la sesión, porque no cambia. Va ligada al token: otra sesión empieza con la caché vacía. La usan
   Monitoreo, la página «Rutas cerradas» y el detalle del camión.

Quedan patentes de ejemplo en dos lugares que no son Monitoreo: `src/data/flota.ts` (vencimientos simulados por
patente, se va con el trabajo de documentos) y el texto de ayuda del buscador de Flota y Zoom («BBCR-45,
Cordillera…»).

## Cambios del 13-11-2026 (compilado, sin publicar)

**Botón «Generar reposición»** en el detalle de la orden (`PROMPT_WEB_REPOSICION.md`). Llama a
`POST /v2/ordenes/:id/reposicion`; la lógica de qué mostrar está en `src/lib/reposicion.ts`, con 13 pruebas.

- Se ofrece con posiciones sin stock o dañadas, `reposicion: null`, una orden que no es reposición y sesión de
  despacho o administración. Además se oculta en `en_bodega` y `cancelada`: ahí la base lo rechaza siempre.
- Con `reposicion` presente va el enlace «Reposición: OT-2-R» en vez del botón.
- Confirmación con el código nuevo y las posiciones que se arrastran. Errores por `codigo`;
  `YA_TIENE_REPOSICION` recarga el detalle y `ORDEN_NO_EXISTE` vuelve a la lista con el aviso.

**Ningún criterio de aceptación está probado contra la API real todavía.** Para el botón quedan solo
OT-47 (101) y OT-48 (100), una vez cada una; OT-2 (9) sirve para ver el enlace.

## Cambios del 18-11-2026 (sin publicar)

1. **«Cierre del día» en Monitoreo y cierre** (`src/pages/monitoreo/CierreDelDia.tsx`, lógica en `src/lib/cierreDia.ts`).
   Una tarjeta por camión con ruta de hoy o aún abierta: conductor, entregadas / no entregadas / pendientes, bultos,
   motivos de las fallidas, paradas con su resultado y botón «Cerrar ruta». No usa endpoints nuevos.
2. **Botón «Cancelar orden»** en el detalle de la orden y «Cancelar» en cada fila de la lista de órdenes
   (`/ordenes`, columna «Acción»), con motivo obligatorio (`ModalCancelarOrden.tsx`, compartido). La orden no se borra (auditoría).
   **El endpoint no existe todavía en la API:** el contrato es una PROPUESTA (`POST /v2/ordenes/:id/cancelar`,
   `{ motivo }`, en `src/api/ordenes.ts`). Hasta que backend lo cree, el botón dará error. Si lo define distinto,
   el ajuste va solo en ese archivo.
2b. **Flota, Disponibilidad y Zoom ya no repiten información.** Gestión de flota queda de solo lectura (camión,
   capacidad, estado, ruta abierta). El proveedor y los vencimientos se editan solo en «Disponibilidad y
   documentos» (botón «Editar» de cada camión; sigue simulado en memoria). Zoom de camiones muestra solo
   estado, conductor y ruta, sin contadores, proveedor ni documentos (eso está en la ficha del camión). El aviso de
   documentos de la campana, para quien solo ve Flota, lleva a `/flota` sin abrir ninguna edición. Se fueron
   también los ejemplos «BBCR-45, Cordillera…» de los buscadores.
2c. **Subir el PDF o imagen de cada documento del camión** (revisión, permiso, seguro) en «Registrar o renovar»,
   con enlace «Ver documento» en la tabla y en la ficha del camión. **Simulado:** el archivo queda en una URL
   temporal del navegador y se pierde al recargar. Falta la API (ver `PETICION_API_JAVIER.md`, punto 3); al
   conectarla solo cambia `establecerArchivoDocumento` en `src/services/flota.service.ts`.
3. **Decisión de auditoría:** los usuarios solo se desactivan, nunca se eliminan. La web ya funciona así.
4. **Pendiente de backend:** que `PATCH /v2/ordenes/:id/asignacion` acepte `despachador` (hoy solo administración).

## Pendiente fuera de la web

| Qué | Dónde está | Para qué |
|---|---|---|
| Script de base 26 | `PETICION_BERNARDO_26_revertir_posicion.sql` | Permite corregir una posición marcada (evento `revertida` con nota) |
| Endpoint `POST /v2/ordenes/:id/posiciones/:posicionId/revertir` | `PROMPT_API_CORREGIR_CARGA_Y_EVIDENCIA.md` §1 | Botón «Corregir» de bodega |
| Campo `entrega` en cada parada de `GET /v2/rutas/:id` | `PROMPT_API_CORREGIR_CARGA_Y_EVIDENCIA.md` §2 | Fotos, firmas y notas en el dashboard |

**OT-18 está trabada:** su única posición quedó marcada como dañada. No se puede confirmar, no admite
reposición y su venta no se puede anular. Se destraba con el script 26: desde «Corregir», o con el SQL que
está al final del script.

## Pendiente en la web

- Pasar a la API lo que sigue simulado: proveedores, vencimientos y disponibilidad de camiones. La ubicación
  espera su API (hoy el mapa no muestra posiciones).
- Pedir confirmación antes de marcar «Dañada» o «Sin stock». Hoy no se puede deshacer hasta que exista el
  script 26.
- Decidir si «Órdenes sin ruta» debe mostrar las órdenes que siguen en bodega. Hoy aparecen, pero la base no
  deja asignarlas a una ruta hasta confirmar la carga.
- Agregar pruebas para la elección automática de camión y conductor, para el botón «Corregir» y para la
  lectura de la evidencia de entregas.
- El bundle principal pesa 539 kB (Vite avisa sobre los 500 kB). Se puede dividir cargando los módulos de a
  uno, a medida que se usan.

## Dónde mirar

- `src/api/`: llamadas a la API y conversión de cada respuesta (si la API cambia una forma, el ajuste va aquí).
- `src/services/`: lo que usan las pantallas; ahí se ve qué es API y qué es simulado.
- `src/lib/`: reglas y cálculos puros, con sus pruebas.
- `src/pages/<módulo>/`: pantallas.
- `src/routes/modulos.ts`: catálogo de módulos y orden del menú.
