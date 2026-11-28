import { listarOrdenesApi } from "../api/ordenes";
import { listarRutasApi } from "../api/rutas";
import { rutasDelDia } from "../lib/cierreDia";
import { ESTADOS_SIN_SALIR, armarMonitoreo, fechaLocal, type Monitoreo } from "../lib/monitoreo";
import type { CamionOperacion, DetalleRuta, OrdenTransporte, ResumenMonitoreo } from "../types";
import { listarComunas } from "./catalogos.service";
import { obtenerRuta } from "./rutas.service";

/**
 * Monitoreo sale de la API: rutas (`GET /v2/rutas` y `/v2/rutas/:id`) y órdenes (`GET /v2/ordenes`). No hay un endpoint
 * de resumen porque con menos de veinte rutas al día no hace falta; el cálculo está en `lib/monitoreo.ts`.
 *
 * Las pantallas piden la lista y el resumen a la vez. Para que no se dupliquen las llamadas, y para que los dos digan
 * lo mismo, se comparte una sola lectura durante unos segundos.
 */
const VIGENCIA_MS = 5_000;
/** Lo mismo que `Monitoreo` más las rutas del día con su detalle, para el cierre. */
interface MonitoreoCompleto extends Monitoreo {
  rutasDelDia: DetalleRuta[];
}

let ultima: { promesa: Promise<MonitoreoCompleto>; desde: number } | null = null;

function cargar(): Promise<MonitoreoCompleto> {
  if (ultima && Date.now() - ultima.desde < VIGENCIA_MS) return ultima.promesa;
  const promesa = leerDeLaApi();
  ultima = { promesa, desde: Date.now() };
  // Si falla, la próxima pantalla vuelve a intentar en vez de heredar el error.
  promesa.catch(() => {
    if (ultima?.promesa === promesa) ultima = null;
  });
  return promesa;
}

async function leerDeLaApi(): Promise<MonitoreoCompleto> {
  const ahora = new Date();
  const hoy = fechaLocal(ahora);
  const ayer = fechaLocal(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 1));

  const [abiertas, cerradas, sinSalir, comunas] = await Promise.all([
    listarRutasApi({ abiertas: true }),
    listarRutasApi({ estado: "cerrada" }),
    listarOrdenesApi({ estado: ESTADOS_SIN_SALIR.join(","), tamano: 200 }),
    // Sin catálogo de comunas solo se pierde la zona, no la pantalla.
    listarComunas().catch(() => []),
  ]);

  // Las cerradas solo importan por las fallidas de hoy. Una ruta de ayer pudo terminar esta mañana; más atrás, no.
  const recientes = cerradas.filter((r) => r.fecha === hoy || r.fecha === ayer);
  const enCurso = abiertas.filter((r) => r.estado === "en_ruta");

  const [detalleAbiertas, detalleCerradas, ordenesPorRuta] = await Promise.all([
    Promise.all(abiertas.map((r) => obtenerRuta(r.id))),
    // Las cerradas salen de la caché de `obtenerRuta` después de la primera vez: no cambian.
    Promise.all(recientes.map((r) => obtenerRuta(r.id))),
    Promise.all(
      enCurso.map(async (r) => [r.id, (await listarOrdenesApi({ ruta_id: r.id, tamano: 200 })).datos] as const),
    ).then((pares) => new Map<number, OrdenTransporte[]>(pares)),
  ]);

  const monitoreo = armarMonitoreo({
    abiertas: detalleAbiertas,
    cerradas: detalleCerradas,
    ordenesPorRuta,
    ordenesSinSalir: sinSalir.datos,
    comunas,
    hoy,
  });
  return { ...monitoreo, rutasDelDia: rutasDelDia(detalleAbiertas, detalleCerradas, hoy) };
}

export async function listarCamionesOperacion(): Promise<CamionOperacion[]> {
  return [...(await cargar()).camiones];
}

export async function obtenerResumenMonitoreo(): Promise<ResumenMonitoreo> {
  return { ...(await cargar()).resumen };
}

/** Las rutas de hoy (y las que siguen abiertas) con sus paradas, para ver y hacer el cierre desde Monitoreo. */
export async function listarCierreDelDia(): Promise<DetalleRuta[]> {
  return [...(await cargar()).rutasDelDia];
}

/** Después de cerrar una ruta: la lectura compartida de unos segundos ya no sirve y hay que volver a pedirla. */
export function olvidarMonitoreo(): void {
  ultima = null;
}
