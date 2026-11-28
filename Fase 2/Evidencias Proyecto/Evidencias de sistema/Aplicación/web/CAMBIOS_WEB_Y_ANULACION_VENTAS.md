# Cambios en la web y pendientes de la API · 2026-10-24

Para: quien ve la API.
Resumen de lo que se hizo hoy en `vialnex-web` y lo que hay que confirmar o ajustar de tu lado.

---

## 1. Qué se hizo en la web

### 1.1 Botón «El día» → «Inicio»
Cambié el texto en la barra superior (`src/components/layout/Topbar.tsx`) y en el menú lateral
(`src/components/layout/Sidebar.tsx`).

### 1.2 Nueva página de Inicio (`src/pages/panel/Panel.tsx`)
- Saludo con la fecha y «Tienes N cosas urgentes y M para hoy».
- **Cómo va la operación:** cinco etapas (Ventas, Bodega, Rutas, En ruta, Cierre). Cada una abre su
  módulo y solo se muestra si el usuario tiene ese módulo.
- **Qué hacer ahora:** tareas agrupadas en Urgente, Para hoy y Pendientes, cada una con un botón.
- **Rutas de hoy:** barra de avance por camión (visible solo con el módulo `monitoreo`).
- **Qué significa cada color:** leyenda.
- No agregué llamadas nuevas a la API. Usa las mismas que la campanita de avisos
  (`src/services/avisos.service.ts`).
- Quité la tabla «Esperan orden de transporte»; esa cola sigue en Despacho.
- En «Rutas de hoy» no aparece la ventana horaria porque monitoreo no entrega ese dato.
- Otros archivos tocados: se exportó `todoRevisado` en `src/lib/avisosNegocio.ts` (sin cambiar su
  lógica) y se agregaron los colores rojo y amarillo en `src/index.css`.

### 1.3 Anular venta (`src/pages/ventas/ListadoVentas.tsx`)
- Menú «⋯» en cada fila con «Ver detalle» y «Anular venta».
- Modal «Anular venta #N»: Motivo (obligatorio), Detalle (opcional) y el aviso de que la venta no
  se borra.
- El filtro de estado ahora dice «Todos (sin anuladas)». **Hoy esas ventas las oculta la web por su
  cuenta**, no la API.
- «Anular venta» queda deshabilitado si la venta ya tiene orden de transporte o ya está anulada
  (`puedeAnularse` en `src/lib/anulacionVenta.ts`).
- Para esto se extendieron `Modal`, `MenuAcciones` e `Icono` en `src/components/ui/`. Los cambios
  son opcionales y no afectan a las otras pantallas.

---

## 2. Lo que la web supone de la API (hay que confirmarlo)

El contrato de anulación **no está en la documentación que tiene el proyecto**, así que se supuso.

```
POST /v2/ventas/:id/anular
Content-Type: application/json

{
  "motivo": "cliente_desistio",
  "detalle": "texto opcional"
}
```

Se espera que responda con la venta, con la misma forma que `GET /v2/ventas/:id` y
`estado: "anulada"`.

Códigos de motivo que manda hoy la web:

| Código | Texto en pantalla |
|---|---|
| `cliente_desistio` | El cliente desistió |
| `error_de_registro` | Error al registrar la venta |
| `duplicada` | Venta duplicada |
| `no_se_puede_despachar` | No se puede despachar |
| `otro` | Otro motivo |

Si el contrato real es distinto, solo hay que cambiar dos archivos:
`src/api/ventas.ts` (ruta y cuerpo) y `src/lib/anulacionVenta.ts` (motivos).

---

## 3. Lo que necesito de la API

1. **Endpoint y cuerpo.** ¿Existe la ruta de arriba? Si no, ¿cuál es la real y qué campos recibe?
2. **Motivos.** ¿La API valida una lista fija o acepta texto libre? Si es una lista, pasar los
   códigos.
3. **Errores con `codigo`** para mostrar un mensaje útil en estos casos:
   - Venta que ya tiene orden de transporte (la web bloquea el botón, pero la API también debería
     rechazarlo).
   - Venta ya anulada.
   - Usuario sin permiso (403). ¿Qué roles pueden anular?
4. **Registro de la anulación.** El modal promete «queda registrado quién la anuló, cuándo y por
   qué». ¿Se guarda? Si sí, devolverlo en `GET /v2/ventas/:id` (quién, cuándo, motivo, detalle)
   para mostrarlo en el detalle de la venta.
5. **Listados.**
   - `GET /v2/ventas?sin_orden=true` no debería devolver ventas anuladas. Si las devuelve,
     aparecen en Despacho, en la campanita de avisos y en el contador «Ventas» del inicio.
   - `GET /v2/ventas` sin filtro de estado: ¿prefieren excluir las anuladas por defecto en la
     API, en vez de que la web las oculte?
6. **Generar orden de una venta anulada.** `POST /v2/ordenes` con una venta anulada debería
   rechazarse. ¿Lo hace hoy?
7. **Dashboard.** Ya está anotado en `REVISION_2026-10-23.md`: «Facturación» suma las ventas
   anuladas. Ahora que se puede anular desde la web, el problema se nota más. Lo ideal es que la
   API entregue el total ya sumado y sin anuladas.

---

## 4. Estado y pendientes de la web

- Pasa `tsc -b` y los 141 tests (`vitest run`).
- **No se probó en el navegador.** Conviene revisar el inicio y el modal en tema claro, tema oscuro
  y celular.
- `oxlint` no corre en la máquina donde se hizo (falta el binario nativo de Windows), así que el
  linter no se ejecutó.
- Falta agregar «Anular venta» también en el detalle de la venta (`DetalleVenta.tsx`).
- Falta mostrar quién anuló, cuándo y por qué (depende del punto 4 de arriba).
- Falta ocultar el botón «Anular» según el rol (hoy lo ve cualquiera con acceso a Ventas; la API
  igual lo bloquea con 403).
- No se agregaron tests para `puedeAnularse` ni para el agrupado de tareas del inicio.
