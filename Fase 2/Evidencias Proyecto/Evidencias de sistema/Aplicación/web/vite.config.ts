import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * SOLO DESARROLLO, para probar la ubicación en vivo con un celular mientras la API y la app móvil no la envían.
 * El celular abre /dev/emisor y manda su GPS aquí; la web lo lee de /dev/ubicaciones (ver `ubicacion.service.ts`).
 * Guarda solo la última posición, en memoria. No entra en el build: `apply: 'serve'`.
 */
function ubicacionDePrueba(): Plugin {
  let ultima: { lat: number; lng: number; velocidadKmh: number | null; registradaEn: string } | null = null

  const PAGINA = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Emisor de prueba</title>
<style>body{font-family:system-ui,sans-serif;margin:0;padding:24px;background:#0b1620;color:#fff}
button{font-size:18px;padding:14px 20px;border:0;border-radius:8px;background:#19c3a3;color:#04221c;font-weight:700;width:100%}
p{line-height:1.4}#estado{font-weight:700}.err{color:#ffb4a8}</style></head><body>
<h1>Emisor de prueba</h1>
<p>Manda la posición de este celular a la web de Monitoreo.</p>
<button id="boton">Empezar a enviar</button>
<p id="estado">Sin enviar.</p><p id="detalle"></p>
<script>
const estado = document.getElementById("estado"), detalle = document.getElementById("detalle"), boton = document.getElementById("boton");
let id = null, ultimoEnvio = 0;
boton.onclick = () => {
  if (id !== null) { navigator.geolocation.clearWatch(id); id = null; boton.textContent = "Empezar a enviar"; estado.textContent = "Detenido."; return; }
  if (!navigator.geolocation || !window.isSecureContext) { estado.className = "err"; estado.textContent = "Este navegador no deja leer el GPS desde una dirección http. Revisa el paso de Chrome (unsafely-treat-insecure-origin-as-secure)."; return; }
  estado.className = ""; estado.textContent = "Pidiendo ubicación...";
  boton.textContent = "Detener";
  id = navigator.geolocation.watchPosition(async (p) => {
    const ahora = Date.now();
    if (ahora - ultimoEnvio < 5000) return;
    ultimoEnvio = ahora;
    const cuerpo = { lat: p.coords.latitude, lng: p.coords.longitude, velocidadKmh: p.coords.speed == null ? null : p.coords.speed * 3.6 };
    try {
      const r = await fetch("/dev/ubicacion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
      estado.className = r.ok ? "" : "err";
      estado.textContent = r.ok ? "Enviando ✓" : "El servidor respondió " + r.status;
    } catch { estado.className = "err"; estado.textContent = "No se pudo enviar."; }
    detalle.textContent = cuerpo.lat.toFixed(5) + ", " + cuerpo.lng.toFixed(5) + " · precisión " + Math.round(p.coords.accuracy) + " m · " + new Date().toLocaleTimeString();
  }, (e) => { estado.className = "err"; estado.textContent = "Sin ubicación: " + e.message; }, { enableHighAccuracy: true, maximumAge: 0 });
};
</script></body></html>`

  return {
    name: 'ubicacion-de-prueba',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/dev/emisor', (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(PAGINA)
      })

      server.middlewares.use('/dev/ubicaciones', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(ultima ? [ultima] : []))
      })

      server.middlewares.use('/dev/ubicacion', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }
        let cuerpo = ''
        req.on('data', (trozo) => (cuerpo += trozo))
        req.on('end', () => {
          try {
            const { lat, lng, velocidadKmh } = JSON.parse(cuerpo)
            if (typeof lat !== 'number' || typeof lng !== 'number') throw new Error('posición inválida')
            ultima = {
              lat,
              lng,
              velocidadKmh: typeof velocidadKmh === 'number' ? velocidadKmh : null,
              registradaEn: new Date().toISOString(),
            }
            res.statusCode = 204
          } catch {
            res.statusCode = 400
          }
          res.end()
        })
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ubicacionDePrueba()],
})
