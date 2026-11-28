import {
  asignarOrdenApi,
  cancelarOrdenApi,
  confirmarCargaApi,
  elegirVehiculoApi,
  escanearApi,
  eventosOrdenApi,
  generarOrdenApi,
  generarReposicionApi,
  incidenciaApi,
  listarOrdenesApi,
  obtenerOrdenApi,
  revertirPosicionApi,
  type FiltrosOrdenesApi,
  type RespuestaBodegaApi,
} from "../api/ordenes";
import { subirArchivoApi, type ArchivoSubido } from "../api/archivos";
import { ErrorApi } from "../api/cliente";
import { listarVehiculosApi, type VehiculoApi } from "../api/vehiculos";
import type { DetalleOrden, EventoCarga, OrdenCreada, OrdenParaRuta, OrdenTransporte } from "../types";

/** Todo sale de la API: lo que hace una pantalla (o la app móvil del bodeguero) lo ven las demás. */
export async function listarOrdenes(filtros: FiltrosOrdenesApi = {}): Promise<OrdenTransporte[]> {
  return (await listarOrdenesApi({ tamano: 200, ...filtros })).datos;
}

export function obtenerOrden(idOCodigo: number | string): Promise<DetalleOrden> {
  return obtenerOrdenApi(idOCodigo);
}

export function eventosOrden(id: number): Promise<EventoCarga[]> {
  return eventosOrdenApi(id);
}

/** La API genera el código de la orden, la guía y un código de barras por posición, y deja la venta `confirmada`. */
export function generarOrden(ventaId: number): Promise<OrdenCreada> {
  return generarOrdenApi(ventaId);
}

/** Una sola llamada, sin reintentos: cada intento que llega a la base es un intento real de crear una orden. */
export function generarReposicion(ordenId: number): Promise<DetalleOrden> {
  return generarReposicionApi(ordenId);
}

/** La orden no se borra: queda `cancelada` con su motivo. Devuelve el detalle ya cancelado. */
export function cancelarOrden(ordenId: number, motivo: string): Promise<DetalleOrden> {
  return cancelarOrdenApi(ordenId, motivo.trim());
}

/** Se guarda en la API. `null` la deja sin asignar. */
export function asignarBodeguero(ordenId: number, usuarioId: string | null): Promise<unknown> {
  return asignarOrdenApi(ordenId, usuarioId);
}

export function listarVehiculos(): Promise<VehiculoApi[]> {
  return listarVehiculosApi();
}

export function elegirVehiculo(ordenId: number, vehiculoId: number): Promise<RespuestaBodegaApi> {
  return elegirVehiculoApi(ordenId, vehiculoId);
}

export function escanear(ordenId: number, codigoBarras: string): Promise<RespuestaBodegaApi> {
  return escanearApi(ordenId, codigoBarras.trim());
}

export function registrarIncidencia(
  ordenId: number,
  posicionId: number,
  incidencia: { tipo: "sin_stock" | "danada"; evidencia_url?: string; observacion?: string },
): Promise<RespuestaBodegaApi> {
  return incidenciaApi(ordenId, posicionId, incidencia);
}

export function revertirPosicion(ordenId: number, posicionId: number, nota: string): Promise<RespuestaBodegaApi> {
  return revertirPosicionApi(ordenId, posicionId, nota);
}

/** Sube la foto de una incidencia. La API admite JPEG, PNG, WebP y HEIC hasta 8 MB; aquí solo se traduce su respuesta. */
export async function subirFoto(archivo: File): Promise<ArchivoSubido> {
  try {
    return await subirArchivoApi(archivo);
  } catch (e) {
    if (e instanceof ErrorApi && e.estado === 413) throw new Error("La foto pasa de 8 MB. Elige una más liviana.");
    if (e instanceof ErrorApi && e.estado === 422) throw new Error(`No se pudo usar esa foto: ${e.message}`);
    throw e;
  }
}

export function confirmarCarga(ordenId: number): Promise<RespuestaBodegaApi> {
  return confirmarCargaApi(ordenId);
}

/** Órdenes que pueden ir en una ruta: en bodega o ya cargadas. */
const ESTADOS_PARA_RUTA = "en_bodega,carga_confirmada,carga_parcial";

/**
 * Las órdenes que todavía no tienen ruta, con su destino para elegir el recorrido. El listado de órdenes no trae
 * el destino, así que se pide el detalle de cada una (solo de las que no tienen ruta).
 */
export async function listarOrdenesSinRuta(): Promise<OrdenParaRuta[]> {
  const sinRuta = (await listarOrdenes({ estado: ESTADOS_PARA_RUTA })).filter((o) => !o.rutaCodigo);
  const detalles = await Promise.all(sinRuta.map((o) => obtenerOrdenApi(o.id)));
  return detalles.map((d) => ({
    id: d.id,
    codigo: d.codigo,
    estado: d.estado,
    cliente: d.guias.map((g) => g.destinatario || g.cliente).join(", "),
    comuna: d.guias.map((g) => g.comuna).filter(Boolean).join(", "),
    bultos: d.avance.bultos,
    vehiculo: d.vehiculoCarga,
  }));
}
