# Estado · app móvil vialNex

Actualizado: 2026-11-07.

## Hecho

**Acceso.** Login por correo, crear y recuperar contraseña, «Mi cuenta» (datos, RUT, teléfono,
cambio de clave). Cliente HTTP único (`src/api.ts`) con `X-API-Key`, JWT y manejo central del 401.
La pantalla de inicio la decide `perfil` (`bodega`, `transporte`, o `null` → elegir).

**Bodega.** Lista de órdenes asignadas (`asignada_a=yo`), carga con escáner (cámara o lector),
tres sonidos, incidencias con foto, cierre con resumen. Camión elegido antes del primer escaneo.
Tarjeta «Capacidad del camión» desde `GET /v2/ordenes/:id/capacidad` (ocupación acumulada de
todas las órdenes del vehículo) separada de «Progreso de la orden».

**Transporte.**
- Mi ruta: al abrir una ruta `planificada`, lo primero es la confirmación del camión que trae la
  ruta (patente grande, marca y modelo, ruta, día, entregas y bultos a bordo) con «Iniciar ruta» y
  el texto «¿No es este camión? Avisa a despacho». No hay selector de camión.
- Recorrido: franja por parada (AM ámbar, PM azul, libre sin etiqueta), botones ↑ ↓ que guardan en
  la API al tocar (`POST /v2/rutas/:id/orden`), «Agrupar por comuna» (`sugerir: true`) con la nota
  «No calcula la ruta más corta». Las paradas resueltas se dibujan arriba, sin flechas, y nada las
  salta (el número y las flechas usan la posición real en el recorrido). Una PM sobre una AM se
  rechaza en el teléfono nombrando las dos; si la API rechaza (`FRANJA_INVALIDA`,
  `PARADA_RESUELTA`), la lista vuelve a como estaba y se muestra su mensaje.
- Parada: cada bulto se responde (ver abajo), devueltos con motivo, foto y firma subidas al
  capturar, borrador local para no perder lo marcado, confirmación con resumen y aviso de reposición.
- Navegación a la dirección con Google Maps o Waze.

**Corrección hecha con el recorrido:** la ruta usaba `entregada` para decidir si una parada estaba
lista. Una parada **fallida** quedaba «Pendiente», se podía abrir para registrar de nuevo y dejaba
«Terminar ruta» bloqueado. Ahora decide `resuelta` y la fila distingue Entregada / No entregada /
Pendiente. También: la comuna nula ya no se muestra como «null» en la ruta ni en la navegación.

**Diseño (`PROMPT_APP_DISENO.md`).** Solo apariencia, en todas las pantallas.
- Colores en un solo módulo, `src/tema/colores.ts`, con paleta clara y oscura. `primario` es
  `#0F7F75` (`#14968E` en oscuro): la app ya no sigue el azul de la web, a propósito. Ningún color
  literal fuera de ese archivo.
- Modo oscuro: `userInterfaceStyle: automatic`, botón de tema arriba a la derecha en todas las
  pantallas; la elección se guarda en el teléfono (AsyncStorage) y manda sobre la del sistema.
- Piezas comunes en `src/componentes/`: encabezado oscuro, tarjeta, botones de 48, campo con icono y
  opción `secreto` (ojo mostrar/ocultar en todas las pantallas de contraseña), casilla «Recordar este
  dispositivo» en el login, etiqueta de estado, barra con su número, contador, pasos, pie de acceso
  con soporte (`soporte@vialnex.app`) y versión, hoja inferior (selectores, incidencia y firma),
  menú del usuario. Iconos con `react-native-svg`.
- La firma es siempre trazo oscuro sobre papel blanco, en los dos temas: queda como imagen en el
  registro de la entrega.

**Entrega por bulto (`PROMPT_APP_ENTREGA_POR_BULTO.md`).** Cambio de regla, a propósito.
- Ningún bulto arranca marcado: sin responder, se entrega o vuelve. Sin responder = el bulto no
  está en `resultados`. Antes arrancaban entregados y confirmar sin mirar registraba como recibido
  lo que se quedó en el camión.
- «Confirmar» queda deshabilitado mientras falte alguno y debajo dice «Faltan N bultos por
  responder» (en bultos físicos, la unidad del resumen).
- «Entregar todo» marca entregados solo los sin responder; no toca lo ya resuelto. Desaparece
  cuando no queda ninguno.
- Borrador con `version: 2`. Uno sin versión (forma anterior, donde «entregado» no dice si el
  conductor lo tocó) se borra al leerlo, la parada parte limpia y se avisa en una línea.
- Lo que se manda no cambió: la lista de bultos solo en la entrega parcial. Sin lista el servidor
  marca todos entregados, que ahora es exactamente lo marcado porque no se confirma con huecos.
- Si aun así llega `BULTOS_SIN_RESPUESTA`, se muestra el mensaje y se recarga: lo marcado se
  conserva y lo nuevo llega sin responder.
- Corrección de paso: al marcar un bulto como devuelto, «vuelven todos» (parada fallida) se
  decidía mirando solo los respondidos; ahora mira cada bulto de la parada.

## Arreglos de la revisión del 23-10 (`PROMPT_APP_ARREGLOS.md`)

- **Grave 1** · `ListaOrdenes`: la etiqueta sale de `avance.sinCarga` («Sin carga», ámbar),
  `avance.cerrable` («Lista», verde) o «En proceso». La pantalla ya no deduce cuándo se puede cerrar.
- **Grave 2** · `ProgresoOrden`: todas las cifras salen de `avance`, ninguna de las posiciones en
  memoria. Número principal: `porcentaje` (posiciones), igual que la lista; bultos en una segunda
  línea rotulada, con `porcentajeBultos` solo si la API lo trae. La franja fija y la línea bajo
  «Confirmar cierre» también pasaron a `avance`.
- **Importante 1** · El campo de escaneo ya no se deshabilita y vuelve a tomar el foco tras cada
  respuesta. Lo que el lector manda mientras se registra otro código va a una cola y se envía en
  orden (antes se perdía). Durante una incidencia o el cierre no se encola: suena error y se avisa.
- **Importante 2** · El resumen de cierre dice cada estado en posiciones y bultos: «2 posiciones · 4 bultos».
- **Importante 3** · Comuna `string | null` en guía, parada y ruta; se omite sin dejar la coma.
- **Importante 5** · El timeout se distingue de la falta de conexión («Se acabó el tiempo de
  espera. Puede que sí haya quedado registrado…»). En la entrega, tras un timeout se consulta la
  ruta (`resuelta`) antes de ofrecer reintentar; si ya quedó, se dice, con lo de la reposición.
- **Importante 6** · «Guardar contraseña» con candado `useRef`.
- **Importante 7** · Si no se puede borrar la sesión, se avisa y se deja una marca en otro
  almacenamiento: el próximo arranque no la restaura y reintenta borrarla.
- **Forma 2** · `mensajeDeError()` en `api.ts`: el texto de la API si lo hay; si no, «No se pudo
  completar la operación. Vuelve a intentar.» y el detalle a la consola (sin cabeceras ni token).
  Cubre también la Forma 1 (500 sin cuerpo).
- **Forma 3** · Áreas de toque a 44 px como mínimo en toda la app.
- **Estilo 3** · Colores repetidos como literales: resuelto con el módulo de tema.

## Cierre de ruta y reporte (30-10)

- **«Terminar ruta» daba error siempre.** `cerrar_ruta` solo deja cerrar a despacho/administración
  y la API no traducía su mensaje («Solo despacho…»): salía 500. Arreglo en base y API, fuera de
  este repo: `../../25_cierre_por_conductor.sql` (el conductor asignado puede cerrar su ruta) y
  `../../PROMPT_API_CIERRE_Y_REPORTE.md`. **Desplegado el 30-10** (script 25 aplicado, API
  compilada y reiniciada). Falta probarlo con un conductor real.
- La app: `terminarRuta` acepta las dos respuestas de la API (la siguiente ruta, o `{ mensaje }`
  sin paradas; antes reventaba al ordenar una ruta sin paradas). Tras cerrar se ve «Ruta X
  cerrada» o la ruta siguiente. El estado de la base es `cerrada`, no `terminada`.
- **Se caía al reordenar:** `POST /rutas/:id/orden` responde solo `id, codigo, paradas`; la app
  reemplazaba la ruta entera y `ruta.vehiculo.patente` quedaba sin definir. Ahora toma las paradas.
- **Reporte «Rutas cerradas»** (`PantallaRutasCerradas`): desde el menú del usuario (transporte)
  y desde la pantalla sin ruta. Rango desde/hasta con ‹ › y atajos (Hoy, Ayer, 7 días, Este mes),
  máximo 31 días, nunca después de hoy. Totales de paradas y bultos; cada ruta se abre para ver
  sus paradas con resultado y motivo. Usa `GET /v2/rutas/mias/cerradas` (ya en producción).

## Capacidad del camión «sin información» (31-10)

- La app consultaba `GET /v2/ordenes/:id/capacidad`, pero ese endpoint **nunca existió en la API**
  (404 «Cannot GET»). Por eso la tarjeta y el resumen de cierre decían «sin información». La app
  estaba bien; se agregó el endpoint en la API (hoy en `../../cambios_api_24-10_a_servidor.diff`): suma lo cargado
  de las órdenes del mismo camión en `en_bodega`, `carga_confirmada` o `carga_parcial`, con el mismo
  cálculo `ocupacion()` de cada escaneo. **Desplegado el 31-10** (responde 401 sin sesión, ya no 404).

## SDK 58 y marca nueva (30-10)

- **Expo SDK 57 → 58** (React Native 0.88.1, React 19.3). `expo-doctor` 20/20, `tsc` y el paquete
  de Android sin errores. Ajustes que pidió RN 0.88: `crearEstilos` ya no usa
  `StyleSheet.NamedStyles` (se quitó); refs con `ComponentRef<typeof …>`; `StatusBar` ya no acepta
  `backgroundColor` (Android es siempre de borde a borde; el encabezado ya suma `insets.top`).
  `react-native-view-shot` pasó a 6.x: la firma usa `captureRef` igual, **probar que se guarde**.
  Un APK viejo no sirve con este código: hay que generar uno nuevo con `eas build`.
- **Marca nueva** (`assets/iconos`, `marca`, `png-*`, `svg`): icono de la app, icono adaptativo y
  monocromático de Android, notificación, favicon y pantalla de inicio rehechos desde esos archivos
  (fondo marino `#0E2A3F`, el mismo del encabezado). El logo de la app ya no es texto: es la imagen
  `png-transparente/vialnex-claro-1024.png`. El `primario` de la app (`#0F7F75`) no se cambió.

## Cuenta sin ficha de conductor (31-10)

- `SIN_PERSONAL` (404): la cuenta entra pero no tiene ficha de personal activa. Lo responden la ruta,
  iniciar/terminar/reordenar, el detalle y la entrega de una parada, y el reporte de rutas cerradas.
  Antes salía en rojo como «No se pudo cargar la ruta» con el texto de la API.
- Ahora es una tarjeta explicativa (`src/componentes/SinFichaConductor.tsx`), con el mismo trato que
  «Hoy no tienes ruta asignada»: «Tu cuenta todavía no está habilitada para conducir», «Falta que
  administración complete tu ficha de operación. Avísales y vuelve a entrar.», el correo de la cuenta y
  «Reintentar» (textos de `PROMPT_APP_CIERRE.md`). Se distingue por el código, no por el texto. La usan
  la ruta, el reporte y la parada. En las acciones de la ruta no se avisa:
  se recarga y aparece la pantalla. En la entrega se avisa en palabras simples y lo marcado queda en el borrador.
- **Entrega por bulto:** revisado de nuevo contra `PROMPT_APP_ENTREGA_POR_BULTO.md` el 31-10. Los seis
  criterios están en el código desde el commit `db8dbb7`. No hubo que cambiar nada.

## Cierre de la app (31-10, `PROMPT_APP_CIERRE.md`)

Con esto la app queda completa a nivel de desarrollo; lo que falta es probarla con un teléfono.

- **1 · Cada bulto se responde.** Ya estaba en el código (ver la sección anterior); se revisó de nuevo
  contra los criterios 1 a 5 y no hubo que cambiar nada.
- **2 · Cuenta sin ficha.** Textos ajustados a los del prompt (sección anterior).
- **3 · Sin stock y dañados por separado.** `Avance` trae `sinStock`, `danadas` y `bultosPendientes`
  (obligatorios: los manda la API desplegada el 31-10).
  - Tarjeta de la carga (`ProgresoOrden`): el número principal es **bultos por cargar**
    (`bultosPendientes` de `bultos`), con la barra en `porcentajeBultos`. Las posiciones pasan a la
    segunda línea. Cuatro contadores, en posiciones: Cargados, Pendientes, Sin stock, Dañados.
  - Lista de órdenes (`BarraAvance`): el mismo número principal («Faltan N de M bultos»), para que la
    lista y la tarjeta no digan cosas distintas (lo que pedía Grave 2). Abajo, posiciones y
    «N sin stock · N dañadas» en vez de «con incidencia».
  - Ningún contador se calcula en el teléfono: `grep -rn "excluidas" src/` solo encuentra el tipo.
  - **Queda igual, a propósito:** el resumen de cierre cuenta posiciones y bultos por estado desde el
    detalle recién pedido al servidor. `avance` no trae los bultos de «sin stock» ni de «dañadas», y
    el resumen los dice (Importante 2 del 23-10).
- **API del 31-10.** El zip `vialnex-api.zip` del 31-10 se desplegó entero y **borró tres cambios ya
  desplegados**: `GET /v2/ordenes/:id/capacidad` y `GET /v2/rutas/mias/cerradas` volvieron a 404, y se
  perdió la traducción de errores de `cerrar_ruta`. El zip se armó desde la API del 24-10 sin esos
  cambios. Se restauraron con un parche probado contra una copia (quedó idéntica y compila). **Aplicado
  el 31-10** (capacidad y rutas cerradas responden 401 sin sesión; `dist/` había quedado de `root` y hubo
  que devolvérsela a `vialnex`).
  - **Registro (07-11):** todo lo que cambió en la API desde el paquete del 24-10 está en un solo archivo,
    `../../cambios_api_24-10_a_servidor.diff`. Reemplaza a los cuatro diffs del 30 y 31-10, que se
    solapaban y están guardados en `../../diffs-reemplazados/`. Ya está aplicado: no es un parche
    pendiente. Solo sirve para reconstruir la API desde el paquete del 24-10, y deja de hacer falta cuando
    se genere el paquete nuevo desde el servidor (`PROMPT_API_LIMPIEZA.md`).

## Corregir una posición marcada (07-11, `PROMPT_APP_CORREGIR.md`)

Caso 2.10 del recorrido del 07-11. Solo app: usa `POST /v2/ordenes/:id/posiciones/:posicionId/revertir`,
que ya estaba desplegado y usa la web.

- **Lista de posiciones:** toda posición que no está `pendiente` (cargada, sin stock o dañada) tiene
  «Corregir». Las pendientes no.
- **Escaneo de una posición ya marcada** (`POSICION_YA_MARCADA`): ya no se muestra el texto del
  servidor, que mandaba a corregir «desde la administración». El aviso rojo dice «Monitor 27 pulgadas
  ya está marcada como sin stock.» con [Corregir] [Cerrar]. Si la pantalla estaba vieja, se relee el
  detalle para nombrar bien la posición.
- **Hoja de corrección:** producto y marca a deshacer, nota obligatoria con la ayuda «Queda en el
  historial de la orden», botón «Corregir» deshabilitado con la nota vacía.
- **Respuesta:** el `avance` del servidor refresca contadores y barra; el `mensaje` se muestra tal cual.
  Se vuelve a consultar la capacidad (deshacer una carga baja bultos del camión).
- **Errores por código:** `POSICION_NO_MARCADA` → «Esa posición ya está pendiente» y recarga;
  `ORDEN_CERRADA` → «La orden ya se cerró: la corrección se pide a despacho» y vuelve a la lista;
  `SIN_PERMISO` → «Tu cuenta no puede corregir esta orden»; `FALTA_NOTA` no debería ocurrir.
- No se tocó el foco ni la cola del campo de escaneo. Compila (`tsc`). **Falta probarlo en el teléfono**
  contra la API: los criterios 1 a 6 del prompt.

## Pendientes conocidos (decididos, no se arreglan ahora)

- **Importante 4 · ruta sin camión.** No puede pasar hoy: `crear_ruta` exige el vehículo y
  `GET /v2/rutas/mia` hace `JOIN vehiculos`, así que una ruta sin camión no se devuelve. Si la
  planificación algún día permite rutas sin camión, `PantallaRuta` lee `ruta.vehiculo.patente`
  sin comprobar y hay que volver acá.
- **Forma 1** · cubierta por Forma 2.
- **Estilo 1 y 2** · sin efecto hoy: tipos de capacidad en `Vehiculo`, borradores que no se
  limpian si la parada no se vuelve a abrir.

## Pendiente

- **Sin probar de punta a punta.** No hay rutas creadas ni credenciales de un conductor; nada del
  perfil transporte se ejecutó contra la API real (tampoco la entrega por bulto ni
  `BULTOS_SIN_RESPUESTA`). Bodega tampoco tiene órdenes asignadas hoy.
- **El diseño no se vio en pantalla.** Compila (`tsc`) y Metro arma el paquete, pero ninguna
  pantalla se revisó en un teléfono, ni en claro ni en oscuro.
- **Del diseño quedaron fuera, porque pedían reglas o datos que no hay:** los contadores y filtros
  del inicio «en curso / sin iniciar» (se usan las etiquetas de la API), el botón de cierre
  deshabilitado hasta poder cerrar (lo decide el servidor) y «la bodega» bajo cada producto cargado.
  Los bultos como número principal y «Sin stock» separado de «Dañados» ya se hicieron (31-10).
- **`avance` completo en toda la API**: el listado, el detalle, escanear, incidencia y confirmar
  devuelven siempre `porcentajeBultos`, `cerrable` y `sinCarga` con el mismo cálculo. Ya no son
  opcionales en `Avance`.
- **`POST /v2/rutas/:id/terminar`**: cuando el cierre lo hace despacho desde la web, responde `403 SIN_PERMISO`
  y se muestra su mensaje tal cual.
- **Despliegue de la API**: no se puede hacer desde este equipo; el servidor rechaza su llave
  (`Permission denied (publickey,password)`). Lo corre quien tenga acceso. El paquete de la API que se
  entrega no trae los diffs desplegados acá: hay que pasárselos a quien lo arma, o se vuelven a perder.
- **Sin verificar en un dispositivo**: el foco del lector de códigos en Android y la cola de
  lecturas (solo se confirman escaneando de verdad), las áreas de toque, el aviso por sesión que no
  se pudo borrar, el camino del timeout en la entrega y el descarte de un borrador viejo.
- El APK de prueba hay que reconstruirlo con `eas build` (SDK 58 y módulos nativos nuevos).
- **Sin verificar sin un teléfono real (cierre del 31-10):** que los cuatro contadores quepan en una
  fila en un teléfono angosto; la tarjeta sin ficha con una cuenta real sin ficha; una orden con una
  posición sin stock y otra dañada (criterio 7); y los criterios 1 a 5 de la entrega por bulto,
  incluido cerrar la app con dos bultos marcados. Lo siguiente es el recorrido de
  `PRUEBA_APP_COMPLETA.md` (48 casos), que no está en las carpetas del proyecto.
- Todo el trabajo sigue sin commit en `master`.
