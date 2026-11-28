import type { DetalleOrden, PosicionOrden } from "../types";

/**
 * Cancelar una orden (no se borra: queda `cancelada` con su motivo, para saber qué pasó). La API solo la cancela si
 * está en bodega, sin ruta, no es una reposición y no tiene nada escaneado; aquí solo se decide si tiene sentido
 * ofrecer el botón. Lo que la web no puede ver (p. ej. las posiciones en el listado) lo rechaza la API con su código.
 */
const ROLES_CANCELACION = ["despachador", "administrador"];

export function puedeCancelar(roles: string[]): boolean {
  return roles.some((r) => ROLES_CANCELACION.includes(r.trim().toLowerCase()));
}

type OrdenCancelable = Pick<DetalleOrden, "estado" | "rutaCodigo" | "ordenOrigenCodigo"> & {
  /** Solo en el detalle. En el listado no vienen y no se revisan. */
  posiciones?: Pick<PosicionOrden, "estado">[];
};

/** En bodega, sin ruta, no es reposición y, si se conocen las posiciones, todas pendientes. Para despacho o administración. */
export function ofrecerCancelacion(orden: OrdenCancelable, roles: string[]): boolean {
  if (orden.estado !== "en_bodega") return false;
  if (orden.rutaCodigo) return false;
  if (orden.ordenOrigenCodigo) return false;
  if (orden.posiciones && orden.posiciones.some((p) => p.estado !== "pendiente")) return false;
  return puedeCancelar(roles);
}

/** El motivo es obligatorio: es lo que queda en la bitácora. Solo se pide que no venga vacío. */
export function motivoCancelacionValido(motivo: string): boolean {
  return motivo.trim().length > 0;
}
