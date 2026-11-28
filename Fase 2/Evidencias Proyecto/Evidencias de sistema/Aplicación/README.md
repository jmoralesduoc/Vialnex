# vialNex: código fuente

| Carpeta | Qué es | Tecnología |
|---|---|---|
| `api/` | API REST (módulos por dominio, JWT, Swagger) | NestJS 11 · TypeScript · pg |
| `web/` | Aplicación web: ventas, bodega, rutas, flota, monitoreo y tablero | React · Vite · TypeScript · Vitest |
| `movil/` | App de bodega y conductor (escaneo, entrega con foto y firma) | Expo · React Native · TypeScript |

Las reglas de negocio viven en PostgreSQL (funciones PL/pgSQL): ver `../Base de datos`.
No se incluyen `node_modules`, compilados ni archivos `.env`: cada carpeta trae `.env.example` cuando aplica.
Instalar con `npm ci` y ejecutar según el `package.json` de cada carpeta.
