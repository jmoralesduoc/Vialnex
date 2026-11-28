import type { DetalleRuta } from "../types";

export interface ResumenCierreRuta {
  total: number;
  entregadas: number;
  /** Con resultado pero no entregadas (entrega fallida). */
  noEntregadas: number;
  /** Todavía sin resultado. */
  pendientes: number;
  /** Estaba en ruta y ya no le queda ninguna parada por resolver: es lo que falta cerrar. */
  porCerrar: boolean;
}

/** Cuenta las paradas de una ruta por resultado. Solo lee lo que guardó la API. */
export function resumenCierreRuta(ruta: DetalleRuta): ResumenCierreRuta {
  const total = ruta.paradas.length;
  const entregadas = ruta.paradas.filter((p) => p.entregada).length;
  const resueltas = ruta.paradas.filter((p) => p.resuelta).length;
  return {
    total,
    entregadas,
    noEntregadas: resueltas - entregadas,
    pendientes: total - resueltas,
    porCerrar: ruta.estado === "en_ruta" && total > 0 && resueltas === total,
  };
}

/**
 * Las rutas del cierre del día: todas las abiertas (una de ayer que sigue abierta también hay que cerrarla) y las
 * cerradas con la fecha de hoy. Primero las que faltan por cerrar, después las abiertas y al final las ya cerradas;
 * dentro de cada grupo, por patente.
 */
export function rutasDelDia(abiertas: DetalleRuta[], cerradas: DetalleRuta[], hoy: string): DetalleRuta[] {
  const prioridad = (r: DetalleRuta) => (resumenCierreRuta(r).porCerrar ? 0 : r.estado === "cerrada" ? 2 : 1);
  return [...abiertas, ...cerradas.filter((r) => r.fecha === hoy)].sort(
    (a, b) => prioridad(a) - prioridad(b) || a.vehiculo.patente.localeCompare(b.vehiculo.patente),
  );
}
