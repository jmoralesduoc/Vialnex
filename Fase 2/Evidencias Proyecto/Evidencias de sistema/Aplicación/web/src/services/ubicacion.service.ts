import { listarUbicacionesApi } from "../api/rutas";
import type { UbicacionCamion } from "../types";

/** De dónde salen las posiciones que se muestran; la tarjeta lo rotula. */
export type OrigenUbicacion = "api" | "sin_api" | "prueba";

export interface ResultadoUbicaciones {
  ubicaciones: UbicacionCamion[];
  origen: OrigenUbicacion;
}

/**
 * Solo en desarrollo: si un celular está enviando su posición al servidor de Vite (`/dev/emisor`, ver `vite.config.ts`),
 * se muestra esa. En el build esta rama no existe.
 */
async function ubicacionesDePrueba(): Promise<UbicacionCamion[]> {
  if (!import.meta.env.DEV) return [];
  try {
    const respuesta = await fetch("/dev/ubicaciones");
    if (!respuesta.ok) return [];
    const recibidas = (await respuesta.json()) as Omit<UbicacionCamion, "patente" | "rutaId">[];
    return recibidas.map((u) => ({ ...u, patente: "CELULAR", rutaId: null }));
  } catch {
    return [];
  }
}

/** Última posición de cada camión con ruta abierta (`GET /v2/rutas/ubicaciones`). Un error de la API se propaga. */
export async function listarUbicaciones(): Promise<ResultadoUbicaciones> {
  const deCelular = await ubicacionesDePrueba();
  if (deCelular.length > 0) return { ubicaciones: deCelular, origen: "prueba" };
  return { ubicaciones: await listarUbicacionesApi(), origen: "api" };
}
