import type { TonoChip } from "../components/ui/StatusChip";
import type { EstadoCamionOperacion, EstadoRuta, ParadaRuta } from "../types";

/** Estados de orden de la base, en el orden en que avanza. Uno nuevo se muestra tal como llega. */
const ETIQUETA_ESTADO_ORDEN: Record<string, string> = {
  en_bodega: "En bodega",
  carga_confirmada: "Carga confirmada",
  carga_parcial: "Carga parcial",
  en_ruta: "En ruta",
  cerrada: "Cerrada",
  cancelada: "Cancelada",
};

export const ESTADOS_ORDEN = Object.keys(ETIQUETA_ESTADO_ORDEN);

const capitalizar = (texto: string) => (texto ? texto.charAt(0).toUpperCase() + texto.slice(1).replace(/_/g, " ") : "—");

export function etiquetaEstadoOrden(estado: string): string {
  return ETIQUETA_ESTADO_ORDEN[estado] ?? capitalizar(estado);
}

export function tonoEstadoOrden(estado: string): TonoChip {
  switch (estado) {
    case "en_bodega":
      return "advertencia";
    case "carga_confirmada":
    case "en_ruta":
      return "info";
    case "carga_parcial":
    case "cancelada":
      return "peligro";
    case "cerrada":
      return "exito";
    default:
      return "neutro";
  }
}

const ETIQUETA_ESTADO_POSICION: Record<string, string> = {
  pendiente: "Pendiente",
  cargada: "Cargada",
  sin_stock: "Sin stock",
  danada: "Dañada",
};

export function etiquetaEstadoPosicion(estado: string): string {
  return ETIQUETA_ESTADO_POSICION[estado] ?? capitalizar(estado);
}

export function tonoEstadoPosicion(estado: string): TonoChip {
  if (estado === "cargada") return "exito";
  if (estado === "pendiente") return "neutro";
  return "peligro";
}

/** Estados de venta que la web sabe nombrar. Uno nuevo de la API se muestra tal como llega. */
const ETIQUETA_ESTADO_VENTA: Record<string, string> = {
  registrada: "Registrada",
  confirmada: "Confirmada",
  anulada: "Anulada",
};

export const ESTADOS_VENTA = Object.keys(ETIQUETA_ESTADO_VENTA);

export function etiquetaEstadoVenta(estado: string): string {
  return ETIQUETA_ESTADO_VENTA[estado] ?? capitalizar(estado);
}

export function tonoEstadoVenta(estado: string): TonoChip {
  if (estado === "anulada") return "peligro";
  return estado === "confirmada" ? "info" : "neutro";
}

export function tonoEstadoRuta(estado: EstadoRuta): TonoChip {
  if (estado === "en_ruta") return "info";
  if (estado === "cerrada") return "exito";
  return "neutro";
}

/**
 * Resultado de una parada. `resuelta` y `entregada` van separadas en la API: una parada resuelta puede ser una
 * entrega fallida, así que no se muestra como entregada.
 */
export function resultadoParada(parada: Pick<ParadaRuta, "resuelta" | "entregada">): { texto: string; tono: TonoChip } {
  if (!parada.resuelta) return { texto: "Pendiente", tono: "neutro" };
  return parada.entregada ? { texto: "Entregada", tono: "exito" } : { texto: "No entregada", tono: "peligro" };
}

export function tonoEstadoCamionOperacion(estado: EstadoCamionOperacion): TonoChip {
  switch (estado) {
    case "en_ruta":
      return "info";
    case "entregado":
      return "exito";
    case "en_bodega":
      return "neutro";
  }
}
