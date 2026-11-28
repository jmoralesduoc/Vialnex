# vialNex · API · Cancelar órdenes y aceptar PDF en archivos

Dos cambios chicos a la API NestJS de vialNex. Ninguno toca la base: el
primero solo llama a una función que Bernardo crea con la petición 30.

**Base de trabajo:** el paquete `api-20261118.tar.gz` bajado del servidor
el 18-11 (paso 5 de `DESPLIEGUE_API.md`). Antes de empezar, compara tu
copia con el servidor (paso 0). Si no coinciden, detente.

**Requisito previo para la parte 1:** `PETICION_BERNARDO_30_cancelar_orden.sql`
aplicada. Compruébalo en la base (solo lectura):

```sql
SELECT has_function_privilege('vialnex_api',
  '"VialNex".cancelar_orden(bigint,bigint,text)', 'EXECUTE');
```

Si da error o `false`, haz solo la parte 2 y avisa.

**No modifiques la base de datos.** No ejecutes `CREATE`, `ALTER`,
`GRANT`, `INSERT`, `UPDATE` ni `DELETE` contra el servidor. Si crees que
falta algo en la base, escríbelo como pendiente para Bernardo.

---

## Principios (los mismos del resto de la API)

- **La base decide.** Quién puede cancelar, desde qué estado y qué pasa
  con la venta lo resuelve `cancelar_orden`. La API no valida roles ni
  estados: solo traduce el error. Es el mismo patrón que
  `POST /v2/ordenes/:id/reposicion` con `crear_reposicion`; cópialo.
- **Errores con código.** Usa `errorConCodigo()` de
  `src/comun/codigos-error.ts`. Nunca hagas `throw` de un objeto plano.
- **El estado HTTP y el código del cuerpo dicen lo mismo.**

---

## Parte 1 · `POST /api/v2/ordenes/:id/cancelar`

### Contrato

```
POST /api/v2/ordenes/:id/cancelar
Cuerpo: { "motivo": "Cliente desistió de la compra" }
```

- `:id` acepta el id numérico o el código (`OT-12`), igual que
  `PATCH /v2/ordenes/:id/asignacion`.
- `motivo`: texto obligatorio, de 1 a 500 caracteres después de quitar
  espacios. DTO nuevo `CancelarOrdenDto` con `class-validator`.
- **Respuesta 200:** el detalle completo de la orden, con el mismo
  formato que `GET /v2/ordenes/:id`, ya con `estado: "cancelada"`. Así la
  web refresca sin pedir de nuevo.

### Qué hace la función

`cancelar_orden(p_orden bigint, p_usuario bigint, p_motivo text)`
devuelve `void`. Resuelve el código a id antes de llamarla y pasa
`req.usuario.sub` como usuario. Llámala dentro de `enTransaccion` con
el usuario, como hacen las demás escrituras.

La función también deja la venta de nuevo en `registrada` y guarda el
motivo en el historial `orden_estados`. La API no hace nada de eso.

### Traducción de errores

La función lanza `RAISE EXCEPTION` con estos textos exactos:

| Texto de la base | HTTP | `codigo` |
|---|---|---|
| `Solo despacho o administración puede cancelar órdenes` | 403 | `SIN_PERMISO` (ya existe) |
| `Motivo de cancelación obligatorio` | 400 | `MOTIVO_INVALIDO` (ya existe) |
| `Motivo de cancelación demasiado largo` | 400 | `MOTIVO_INVALIDO` |
| `Orden inexistente` | 404 | `ORDEN_NO_EXISTE` (ya existe) |
| `La orden ya está cancelada` | 409 | `ORDEN_YA_CANCELADA` (nuevo) |
| `Una reposición no se cancela` | 409 | `ES_REPOSICION` (nuevo) |
| `Solo se cancela una orden en bodega y sin ruta` | 409 | `ORDEN_NO_CANCELABLE` (nuevo) |
| `La orden tiene bultos escaneados: corregirlos antes de cancelar` | 409 | `TIENE_CARGA` (nuevo) |

Compara por **inclusión del texto** (`mensaje.includes(...)`), no por
igualdad: Postgres puede anteponer contexto. Cualquier otro error de la
base sale como 500 y queda en el log, sin inventarle un código.

Agrega los cuatro códigos nuevos a `CODIGOS` y documéntalos en Swagger.

### Swagger

`@ApiOperation` con summary «Cancelar una orden» y una descripción que
diga: despacho o administración; solo en bodega, sin ruta y sin bultos
escaneados; no se borra, queda cancelada con su motivo; la venta vuelve
a poder despacharse. Un `@ApiResponse` por cada código de la tabla.

### Criterios de aceptación

Prueba contra la base del servidor **solo con órdenes de prueba** que
Javier te indique. Una orden cancelada no se puede descancelar.

1. Despachador cancela una orden en bodega sin escanear → 200, estado `cancelada`.
2. La misma otra vez → 409 `ORDEN_YA_CANCELADA`.
3. Sin `motivo`, o con solo espacios → 400. Si lo frena el DTO, vale el
   código que ya usa el `ValidationPipe` global (`DATOS_INVALIDOS`); si
   llega a la base, `MOTIVO_INVALIDO`. Lo importante es que el cuerpo
   traiga un `codigo` y no salga un 500.
4. Token de bodeguero → 403 `SIN_PERMISO`. No gasta orden: la función
   rechaza antes de escribir.
5. Id inexistente → 404 `ORDEN_NO_EXISTE`.
6. Orden con un bulto escaneado → 409 `TIENE_CARGA`.
7. `GET /v2/ordenes/:id` de la orden cancelada → `estado: "cancelada"`.
8. La venta de esa orden quedó en `registrada`, comprobado con un SELECT
   de solo lectura.

---

## Parte 2 · Aceptar PDF en `POST /api/v2/archivos`

La web necesita adjuntar el PDF de la revisión técnica, el permiso de
circulación y el seguro, y registrarlo con
`POST /v2/documentacion-vehicular/vehiculos/:id/documentos`, cuyo campo
`archivo_url` ya acepta la ruta que devuelve `/v2/archivos`. Lo único
que falta es que `/v2/archivos` acepte PDF.

En `src/archivos/archivos.service.ts`:

1. Agrega `'application/pdf': '.pdf'` a `TIPOS`.
2. **Verifica el contenido, no solo el tipo declarado.** El `mimetype`
   lo manda el cliente y se puede falsear. Para PDF, exige que el buffer
   empiece con `%PDF-`. Si no, 422 con un mensaje claro. Para las
   imágenes, verifica también los primeros bytes: JPEG `FF D8 FF`, PNG
   `89 50 4E 47`, WebP `RIFF....WEBP`, y en HEIC `ftyp` en el byte 4.
3. Que `tipoDe()` devuelva `application/pdf` para `.pdf`.
4. El límite se queda en 8 MB (`TAMANO_MAXIMO`), que coincide con la web.

En `src/archivos/archivos.controller.ts`, al servir un archivo:

- Agrega `X-Content-Type-Options: nosniff` a todas las respuestas.
- Para PDF, agrega `Content-Disposition: inline; filename="documento.pdf"`.
- Actualiza los textos de Swagger: ya no son solo fotografías.

### Criterios de aceptación

1. Subir un PDF real → 201 con `url` terminada en `.pdf`.
2. `GET` de esa url → `Content-Type: application/pdf` y `nosniff`.
3. Un `.txt` renombrado a `.pdf` y enviado como `application/pdf` → 422.
4. Una foto JPEG sigue funcionando igual que antes. **La app móvil
   depende de esto para las evidencias de entrega.**
5. Un archivo de más de 8 MB → rechazado.

---

## Al terminar

1. `npm run build` sin errores.
2. Entrega un `.diff` contra el paquete del 18-11, para que Javier lo
   revise antes de desplegar.
3. **No despliegues.** Javier despliega con `DESPLIEGUE_API.md`. Si
   compilas en el servidor, siempre como `sudo -u vialnex` y con `&&`
   antes del `restart`.
