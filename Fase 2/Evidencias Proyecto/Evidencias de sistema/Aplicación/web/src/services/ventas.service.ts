import {
  anularVentaApi,
  crearVentaApi,
  listarVentasApi,
  obtenerVentaApi,
  type AnulacionVentaApi,
  type FiltrosVentasApi,
  type NuevaVentaApi,
} from "../api/ventas";
import type { Venta } from "../types";

/** La venta queda «anulada» y ya no puede recibir orden de transporte. No se borra. */
export function anularVenta(id: number, anulacion: AnulacionVentaApi): Promise<Venta> {
  return anularVentaApi(id, anulacion);
}

/** Registra la venta en la base. El precio viene en la respuesta: la web no lo calcula. */
export function crearVenta(venta: NuevaVentaApi): Promise<Venta> {
  return crearVentaApi(venta);
}

export function listarVentas(filtros: FiltrosVentasApi = {}): Promise<Venta[]> {
  return listarVentasApi(filtros);
}

/** Las que esperan que despacho les genere la orden de transporte. */
export function listarVentasSinOrden(): Promise<Venta[]> {
  return listarVentasApi({ sin_orden: true });
}

/** `GET /v2/ventas/:id`: con sus líneas, el precio de cada una y el neto. 404 `VENTA_NO_EXISTE` si no está. */
export function obtenerVenta(id: number): Promise<Venta> {
  return obtenerVentaApi(id);
}
