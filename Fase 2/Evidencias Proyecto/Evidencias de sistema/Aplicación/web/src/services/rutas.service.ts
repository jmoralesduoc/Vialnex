import {
  agregarOrdenesApi,
  cerrarRutaApi,
  crearRutaApi,
  listarRutasApi,
  obtenerRutaApi,
  type FiltrosRutasApi,
  type NuevaRutaApi,
} from "../api/rutas";
import { leerToken } from "../api/cliente";
import type { DetalleRuta, Ruta } from "../types";

/** Las rutas viven en la API: crear, asignar órdenes y cerrar lo valida la base (permisos y estados). */
export function listarRutas(filtros: FiltrosRutasApi = {}): Promise<Ruta[]> {
  return listarRutasApi(filtros);
}

/**
 * El detalle de una ruta cerrada no cambia nunca, así que se guarda sin vencimiento mientras dure la sesión: los
 * refrescos de Monitoreo y del dashboard solo vuelven a pedir las rutas abiertas. Va ligada al token para que otra
 * sesión en el mismo navegador no herede lo que pidió la anterior.
 */
let cerradas: { token: string | null; porId: Map<number, DetalleRuta> } = { token: null, porId: new Map() };

export async function obtenerRuta(id: number): Promise<DetalleRuta> {
  const token = leerToken();
  if (cerradas.token !== token) cerradas = { token, porId: new Map() };
  const guardada = cerradas.porId.get(id);
  if (guardada) return guardada;
  const detalle = await obtenerRutaApi(id);
  if (detalle.estado === "cerrada" && cerradas.token === token) cerradas.porId.set(id, detalle);
  return detalle;
}

/** El orden de `ordenes` es el recorrido. */
export function crearRuta(ruta: NuevaRutaApi): Promise<DetalleRuta> {
  return crearRutaApi(ruta);
}

export function agregarOrdenes(rutaId: number, ordenes: number[]): Promise<DetalleRuta> {
  return agregarOrdenesApi(rutaId, ordenes);
}

export function cerrarRuta(rutaId: number): Promise<DetalleRuta> {
  return cerrarRutaApi(rutaId);
}
