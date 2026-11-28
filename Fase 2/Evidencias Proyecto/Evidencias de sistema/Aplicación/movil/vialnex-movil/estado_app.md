# Estado de la app vialNex

Foto al **31-10-2026**: cómo está hoy la app móvil y lo que la rodea (la API, el servidor y el dashboard web).
El historial de cada cambio, con sus motivos, está en [ESTADO.md](ESTADO.md).

## Resumen

| Pieza | Estado |
| --- | --- |
| App móvil (bodega y conductor) | Construida. Compila sin errores en Expo SDK 58. **No se ha probado de punta a punta con usuarios reales.** |
| API (NestJS) | Al día (31-10): versión nueva con `sinStock`, `danadas` y `bultosPendientes`, más la capacidad del camión, el reporte de rutas cerradas y el cierre por conductor, que hubo que restaurar después de desplegar el paquete nuevo. |
| Base de datos | Script `25_cierre_por_conductor.sql` aplicado: el conductor puede cerrar su ruta. |
| Dashboard web | Rediseñado con gráficos y una página de rutas cerradas. **Falta publicarlo** (`deploy-vialnex.ps1`). |
| APK | **Hay que generarlo de nuevo**: el que existe es anterior al SDK 58 y no sirve con este código. |
| Git | Todo lo del 23-10 en adelante está **sin commit** en `master`. |

## Qué hace la app

**Acceso.** Inicio de sesión por correo, crear y recuperar contraseña, «Mi cuenta» y modo claro u oscuro.
La pantalla de inicio depende del perfil de la cuenta: bodega, transporte, o elegir si tiene los dos.

**Bodega.**
- Lista de las órdenes asignadas a quien entra.
- Elegir el camión antes del primer escaneo.
- Escanear con la cámara o con un lector. Lo que llega mientras se registra otra lectura espera en una cola, en vez de perderse.
- Registrar incidencias con foto.
- Cerrar la orden con un resumen.
- Ver la tarjeta «Capacidad del camión»: peso y volumen ocupados, sumando todas las órdenes que van en ese camión.

**Conductor.**
- Confirmar el camión e iniciar la ruta.
- Ordenar las paradas con ↑ ↓ o «Agrupar por comuna».
- Navegar a la dirección con Google Maps o Waze.
- Entregar bulto por bulto, con los devueltos y su motivo, foto y firma.
- **Terminar la ruta.** Después de cerrarla, la app muestra la ruta siguiente o el mensaje «Ruta X cerrada».
- **Ver el reporte de rutas cerradas** por rango de fechas (máximo 31 días). Se abre desde el menú del usuario o desde la pantalla sin ruta.

## Cambios de esta semana (30 y 31-10)

1. **«Terminar ruta» daba error siempre.** La base solo dejaba cerrar a despacho, y la API devolvía un 500.
   Se corrigió en la base, en la API y en la app. Ya está desplegado.
2. **La app se caía al reordenar paradas.** Ya no se cae.
3. **Nuevo reporte «Rutas cerradas»** en la app, con su endpoint `GET /v2/rutas/mias/cerradas`.
4. **«Capacidad del camión: sin información».** El endpoint `GET /v2/ordenes/:id/capacidad` no existía en la API. Se agregó y está desplegado.
5. **Expo SDK 57 → 58** (React Native 0.88.1, React 19.3) para que la app abra en Expo Go 58.
6. **Marca nueva:** icono de la app, icono adaptativo de Android, notificación, pantalla de inicio y logo, todos con el fondo marino `#0E2A3F`.
7. **Un mensaje más claro cuando el servidor tarda** en el inicio de sesión.
8. **Cuenta sin ficha de conductor (`SIN_PERSONAL`).** Ya no sale como error en rojo. Se muestra una pantalla que explica qué pedirle a administración, con el correo de la cuenta y «Volver a consultar».
9. **Dashboard web:**
   - Las tarjetas de arriba llevan anillos y gráficos.
   - Hay una tarjeta nueva «Rutas cerradas». Abre una página con filtro de fechas, gráficos y la lista con fotos, firmas y notas.
   - Ventas por estado es una dona y el avance de cada camión, un anillo.

## Cómo correrla

```powershell
npx expo start                                  # probar con Expo Go 58 en el teléfono
npx tsc --noEmit                                # revisar tipos (hoy: sin errores)
npx eas build -p android --profile preview      # APK para instalar en los teléfonos
```

La app apunta a `https://api.vialnex.app/api`; la dirección y la llave de la app están en `app.json` → `extra`.

**Despliegue de la API** (en el servidor `vialnex`):

1. Copiar el diff a `/tmp`.
2. Aplicarlo con `sudo -u vialnex patch -p2`.
3. Compilar con `sudo -u vialnex npm run build`.
4. Reiniciar con `sudo systemctl restart vialnex-api`.
5. Revisar que `https://api.vialnex.app/api/salud` responda.

No existe un script de despliegue para la API.

**Despliegue de la web:** `.\deploy-vialnex.ps1` en `Desktop\VialNex\web`.

## Pendiente, en orden

1. **Publicar el dashboard web** con `deploy-vialnex.ps1`.
2. **Generar el APK nuevo** con `eas build` e instalarlo en los teléfonos de prueba.
3. **Probar con un conductor real:** iniciar la ruta, entregar (completa, parcial y fallida), terminar la ruta y abrir el reporte de rutas cerradas.
4. **Probar la firma:** confirmar que se guarda la imagen. La librería que la captura (`react-native-view-shot`) se actualizó a la versión 6.
5. **Probar en bodega la capacidad del camión** con la orden OT-20. Si aparece «Capacidad sin comprobar», faltan las medidas del camión BCDF-12 en la base; se completan desde la web.
6. **Revisar en un teléfono, en Android:** el diseño en modo claro y oscuro, el foco del lector de códigos y la cola de lecturas.
7. **Hacer commit** del trabajo en una rama, separado en tres partes: cierre y reporte, SDK 58, y marca nueva con capacidad.

## Decidido no hacer por ahora

- **Rutas sin camión.** No pueden existir hoy, porque la base exige el vehículo. Si algún día se permiten, hay que ajustar `PantallaRuta`.
- **Datos que la API todavía no entrega.** Separar «Sin stock» de «Dañados» y mostrar los bultos pendientes como número principal se puede hacer cuando la API agregue esos datos.
- **Filtro de fechas del dashboard web.** Hoy filtra en el navegador. Si las rutas cerradas llegan a ser miles, conviene que la API acepte `desde` y `hasta`.
