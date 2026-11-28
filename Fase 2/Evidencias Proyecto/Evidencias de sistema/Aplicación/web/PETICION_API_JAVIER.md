# Petición a la API — cambios que necesita la web

Fecha: 18-11-2026. Para: Javier (API). De: equipo web.

La web ya está lista para los tres puntos. Cada uno dice qué endpoint necesitamos, qué debe hacer y cómo lo usa la web,
para que el contrato quede igual de ambos lados. Si algo se define distinto, avísanos: el ajuste en la web es solo en
`src/api/` (un archivo por punto).

Orden sugerido: **1** (cambio chico) → **2** (cancelar órdenes) → **3** (documentos de los camiones, el más grande).

---

## 1. Que el despachador pueda asignar la OT al bodeguero

`PATCH /v2/ordenes/:id/asignacion` hoy responde **403 «No es administrador»** a todos menos administración.

**Qué necesitamos:** que también lo pueda hacer el rol `despachador` (igual que `POST /v2/rutas/:id/cerrar`, que ya
acepta despachador o administrador).

- Cuerpo y respuesta no cambian: `{ usuario_id: string | null }` (`null` quita la asignación).
- Sigue valiendo solo mientras la orden está `en_bodega` (`ORDEN_CERRADA` en otro caso).
- Detalle menor de Swagger: la descripción dice «Mandar vehiculo nulo o vacío quita la asignación», pero el campo
  real es `usuario_id`. Conviene corregir el texto.

**Cómo lo usa la web:** no bloquea nada por rol; muestra el selector de bodeguero a todos y, si la API responde 403,
muestra su mensaje. Apenas cambies el permiso funciona, sin tocar la web. (Solo cambiaremos el texto «Solo la
administración puede asignar» de la pantalla de órdenes.)

---

## 2. Cancelar órdenes (no eliminarlas)

Hoy no hay ningún endpoint para cancelar ni borrar una orden. El estado `cancelada` existe en el listado, pero nada lo
asigna. Decisión tomada: **las órdenes no se borran, se cancelan**, para que quede el registro de qué pasó (auditoría).

### Endpoint propuesto

```
POST /v2/ordenes/:id/cancelar
{ "motivo": "Cliente anuló la compra" }
```

La web manda **una sola llamada** (sin reintentos) y después vuelve a leer `GET /v2/ordenes/:id`.

### Qué debe hacer

- Pasar la orden a `cancelada`.
- Guardar **quién, cuándo y por qué** (`motivo` obligatorio, máx. 300 caracteres; la web ya lo corta).
- Dejarlo en la bitácora `GET /v2/ordenes/:id/eventos` (como ya se hace con `revertida`), con el motivo en
  `observacion`, para que se vea en el detalle.
- No borrar nada: posiciones, guía y eventos se conservan.

### Reglas que tienes que definir (la web solo avisa, la API decide)

| Pregunta | Propuesta de la web |
|---|---|
| ¿En qué estados se puede cancelar? | `en_bodega`, `carga_parcial` y `carga_confirmada`, **siempre sin ruta**. No en `en_ruta`, `cerrada` ni `cancelada`. |
| ¿Qué roles pueden? | `despachador` y `administrador`. |
| ¿Qué pasa con las posiciones ya cargadas? | Se conservan; la orden queda cancelada. ¿Hay que liberar algo en bodega? |
| ¿Qué pasa con la venta? | ¿Vuelve a quedar «sin orden» para poder generar otra? ¿O sigue `confirmada`? Hoy una venta con orden no se puede anular. |
| ¿Y una reposición (`OT-2-R`) ligada a esta orden? | ¿Se cancela también, se bloquea la cancelación o queda sola? |

### Códigos de error

La web arma el mensaje por el campo `codigo`, no por el texto. Con estos nombres ya sale un mensaje claro; si usas
otros, dinos cuáles:

| `codigo` | Cuándo | HTTP sugerido |
|---|---|---|
| `ORDEN_NO_EXISTE` | No existe | 404 |
| `ORDEN_CERRADA` | Ya salió o terminó, no admite cancelar | 409 |
| `ORDEN_YA_CANCELADA` | Ya estaba cancelada | 409 |
| `ORDEN_YA_EN_RUTA` | Tiene ruta asignada | 409 |
| `FALTA_MOTIVO` | Motivo vacío | 422 |
| `SIN_PERMISO` | No es despachador ni administrador | 403 |

Un código que la web no conozca se muestra con el texto que mande la API (`motivo` del error).

**Cómo lo usa la web:** botón «Cancelar» en cada fila de la lista de órdenes y «Cancelar orden» en el detalle, solo
para despachador/administrador y solo en órdenes sin ruta que no estén en ruta, cerradas ni canceladas. Pide el motivo,
llama al endpoint y recarga. **Hasta que exista el endpoint, el botón responde con error al confirmar.**

---

## 3. Documentos de los camiones (revisión técnica, permiso de circulación y seguro)

Hoy los documentos son **simulados**: la fecha de vencimiento se guarda en memoria del navegador y se pierde al
recargar. No hay tabla ni endpoint. La web ya tiene la pantalla «Disponibilidad y documentos» donde se registra la
fecha y **se sube el PDF o la imagen** del documento, pero hoy ese archivo tampoco se guarda en ningún lado.

### 3.1 Dónde guardarlo

Una tabla de documentos por vehículo. Propuesta:

```
vehiculo_documentos
  id, vehiculo_id, tipo, vence_en (date), archivo_url,
  subido_por (usuario), subido_en, reemplazado_en (null = vigente)
```

- `tipo`: `revision_tecnica` | `permiso_circulacion` | `seguro` (los mismos tres valores que ya usa la web).
- **Con historial:** al renovar, el documento anterior no se pisa; queda con `reemplazado_en`. Es el respaldo si
  alguien revisa qué documento estaba vigente un día.

### 3.2 Endpoints propuestos

```
GET /v2/vehiculos                         → cada vehículo trae sus documentos vigentes:
   documentos: {
     revision_tecnica:    { vence_en: "2027-03-15", archivo_url: "/archivos/...", subido_en: "...", subido_por: "Nombre" } | null,
     permiso_circulacion: { ... } | null,
     seguro:              { ... } | null
   }

PUT /v2/vehiculos/:id/documentos/:tipo
   { "vence_en": "2027-03-15", "archivo_url": "/archivos/..." }   (archivo_url opcional)
   → 200 con el documento guardado

GET /v2/vehiculos/:id/documentos/:tipo/historial   (opcional, para una segunda etapa)
```

- Roles que pueden escribir: ¿despachador y administrador? Dinos qué decides.
- Errores (por `codigo`): `VEHICULO_NO_EXISTE` (ya existe), `FECHA_INVALIDA` (422), `TIPO_DOCUMENTO_INVALIDO` (422).
- La web valida solo que la fecha no venga vacía y que el archivo sea PDF/imagen de hasta 8 MB; lo demás lo decide la API.

### 3.3 Archivos: aceptar PDF

`POST /v2/archivos` hoy acepta solo **JPEG, PNG, WebP y HEIC hasta 8 MB** (lo usan las fotos de incidencias de bodega).
Los documentos de los camiones normalmente son **PDF**. Necesitamos una de dos cosas:

- que `POST /v2/archivos` acepte también `application/pdf`, o
- un endpoint aparte para documentos.

Además, estos documentos son sensibles: la descarga (`archivo_url`) debería requerir sesión, no ser pública. Dinos cómo
se piden (la web hoy arma las fotos con `urlDelServidor()`).

### 3.4 Cómo lo usa la web cuando exista

El flujo de la pantalla ya está hecho; al conectar la API solo cambia `src/services/flota.service.ts`:

1. La persona elige fecha y archivo en el modal «Registrar o renovar».
2. La web sube el archivo con `POST /v2/archivos` y recibe la `url`.
3. La web llama a `PUT /v2/vehiculos/:id/documentos/:tipo` con `vence_en` y `archivo_url`.
4. Cada celda muestra la fecha, el estado y el enlace «Ver documento»; la ficha del camión también.

### 3.5 Proveedor del camión (relacionado, más grande)

El **proveedor** de cada camión (y la lista de proveedores con sus contactos y los avisos por documentos vencidos)
también es simulado hoy. Está fuera de lo urgente, pero conviene decidirlo junto con los documentos:

- `vehiculos.proveedor_id` y una tabla `proveedores` (nombre, contacto, correo, teléfono).
- Avisos enviados a proveedores: hoy la web arma un mensaje y abre el correo o WhatsApp; no se registra en ningún lado.

¿Lo hacemos ahora o en una segunda etapa?

---

## Resumen de lo que necesitamos de ti

| # | Qué | Urgencia |
|---|---|---|
| 1 | Permitir `despachador` en `PATCH /v2/ordenes/:id/asignacion` | Alta (cambio chico) |
| 2 | `POST /v2/ordenes/:id/cancelar` con motivo, bitácora y reglas arriba | Alta |
| 3 | Documentos de camiones: tabla, `GET`/`PUT` y PDF en archivos | Media |
| 3b | Proveedores en la base | Baja / a decidir |

## Lo que NO necesita cambios

- **Usuarios:** solo se desactivan, nunca se eliminan (por auditoría). `DELETE /v2/usuarios/:id` queda como está.
- **Cierre del día** (Monitoreo y cierre): usa endpoints que ya existen (`GET /v2/rutas`, `GET /v2/rutas/:id`,
  `POST /v2/rutas/:id/cerrar`).

## Pendientes de antes que siguen abiertos (de `estado_web.md`)

- Script de base 26 (`PETICION_BERNARDO_26_revertir_posicion.sql`) y su endpoint de corregir carga, para destrabar OT-18.
- Campo `entrega` en cada parada de `GET /v2/rutas/:id` (fotos, firmas y notas en el dashboard).

---

## Seguimiento 19-11-2026 — al conectar los puntos 1, 2 y 3

La web ya usa la asignación por despacho, `POST /v2/ordenes/:id/cancelar` y `documentacion-vehicular`. Al conectarlos
aparecieron tres cosas que no calzan. Ninguna se tocó en la API ni en la base.

### A. Un PDF subido no se acepta como `archivo_url` (bloquea «registrar un documento con PDF»)

`POST /v2/archivos` ya acepta PDF y devuelve algo como `/api/v2/archivos/2026-11/<32 hex>.pdf`. Pero
`validateDocument` en `src/documentacion-vehicular/service.ts` (línea 16) solo deja pasar rutas propias que terminen
en `.jpg|png|webp|heic`:

```ts
/^\/api\/v2\/archivos\/\d{4}-\d{2}\/[a-f0-9]{32}\.(jpg|png|webp|heic)$/
```

Con un PDF, el registro responde **400 «archivo_url debe ser una URL HTTPS o la ruta devuelta por
/api/v2/archivos»**. Con imágenes funciona. **Qué necesitamos:** agregar `pdf` a esa expresión (y, si quieres, un
caso en `test/documentacion.test.cjs`). La web no cambia: hoy muestra ese 400 dentro del modal.

### B. El código del motivo vacío al cancelar es `MOTIVO_INVALIDO`, no `FALTA_MOTIVO`

La tabla de códigos que nos pasaste dice `FALTA_MOTIVO`; la API manda `MOTIVO_INVALIDO` (400) para motivo vacío y
para más de 500 caracteres. La web muestra el texto de la API para `MOTIVO_INVALIDO` y tiene `FALTA_MOTIVO` por si
lo cambias. Solo confirma cuál queda.

### C. Columnas de `GET …/vehiculos/:id` y `GET …/monitoreo` sin documentar

Ambos devuelven `SELECT *` de vistas (`v_documentacion_vehiculos`, `v_monitoreo_documental_vehiculos`) cuya
definición no está en `vialnex_esquema.sql` ni en el código. Para no adivinar nombres de columnas, la web usa
`GET …/vehiculos/:id/historial` (columnas explícitas) y toma, por tipo, **el último documento sin anular** en el orden
en que lo devuelve la API (`vigente_desde DESC, id DESC`). Si la vista elige el «documento seleccionado» de otra
forma, avísanos, o documenta sus columnas en Swagger y la web pasa a usar la vista (una llamada por camión, igual que
ahora).
