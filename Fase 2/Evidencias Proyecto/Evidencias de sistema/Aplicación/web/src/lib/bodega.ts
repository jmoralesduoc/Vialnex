import type { Bodeguero, OrdenTransporte, Venta } from "../types";

/** Nombre del rol en la base (`bodega`); `bodeguero` se acepta por si el rol se renombra. */
const ROLES_BODEGUERO = ["bodega", "bodeguero"];

const esRolBodeguero = (rol: string) => ROLES_BODEGUERO.includes(rol.trim().toLowerCase());

/** Una persona es de bodega si tiene el rol de bodega. */
export function esBodeguero(roles: string[]): boolean {
  return roles.some(esRolBodeguero);
}

/** Opciones del selector de asignación: los activos, más el actual de la orden aunque ya no pueda recibir órdenes. */
export function opcionesDeAsignacion(
  bodegueros: Bodeguero[],
  actualId: string | null,
): { valor: string; etiqueta: string }[] {
  const opciones = bodegueros.filter((b) => b.activo).map((b) => ({ valor: b.id, etiqueta: b.nombre }));
  if (actualId && !opciones.some((o) => o.valor === actualId)) {
    const actual = bodegueros.find((b) => b.id === actualId);
    opciones.push({ valor: actualId, etiqueta: actual ? `${actual.nombre} (inactivo)` : "Ya no es bodeguero" });
  }
  return opciones;
}

/**
 * Solo una orden en bodega se puede reasignar o cargar; fuera de bodega la API responde ORDEN_CERRADA.
 * Aquí solo decide qué controles se muestran.
 */
export function estaEnBodega(orden: OrdenTransporte): boolean {
  return orden.estado === "en_bodega";
}

export interface CargaBodeguero {
  bodeguero: Bodeguero;
  ordenes: number;
  /** Bultos que le faltan cargar, según el avance que calcula la base. */
  bultos: number;
}

/**
 * Cuántas órdenes en bodega tiene asignadas cada bodeguero activo, para que quien asigna elija con esa
 * información. Solo lee lo que guardó la API: la asignación se hace a mano y se guarda con PATCH /asignacion.
 */
export function cargaPorBodeguero(bodegueros: Bodeguero[], ordenes: OrdenTransporte[]): CargaBodeguero[] {
  return bodegueros.filter((b) => b.activo).map((bodeguero) => {
    const suyas = ordenes.filter((o) => o.asignadaA?.id === bodeguero.id && estaEnBodega(o));
    return {
      bodeguero,
      ordenes: suyas.length,
      bultos: suyas.reduce((total, o) => total + (o.avance.bultos - o.avance.bultosCargados), 0),
    };
  });
}

/**
 * Ordena las ventas que esperan orden por fecha de despacho y, dentro del mismo día, por ventana horaria
 * (las ventanas acotadas antes que «libre»).
 */
export function ordenarVentasDespacho(ventas: Venta[]): Venta[] {
  return [...ventas].sort((a, b) => {
    const fechaA = a.fechaDespacho ?? "9999-99-99";
    const fechaB = b.fechaDespacho ?? "9999-99-99";
    if (fechaA !== fechaB) return fechaA.localeCompare(fechaB);

    const desdeA = a.ventanaDesde ?? "99:99";
    const desdeB = b.ventanaDesde ?? "99:99";
    if (desdeA !== desdeB) return desdeA.localeCompare(desdeB);

    const hastaA = a.ventanaHasta ?? "99:99";
    const hastaB = b.ventanaHasta ?? "99:99";
    if (hastaA !== hastaB) return hastaA.localeCompare(hastaB);

    return a.id - b.id;
  });
}

/**
 * Una venta sin orden tiene plazo encima si su fecha de despacho ya venció, o si es para hoy con ventana AM.
 */
export function ventaTienePlazoEncima(
  venta: Pick<Venta, "fechaDespacho" | "ventanaDesde" | "ventanaHasta">,
  hoyIso: string,
): boolean {
  if (!venta.fechaDespacho) return false;
  if (venta.fechaDespacho < hoyIso) return true;
  if (venta.fechaDespacho === hoyIso) {
    const desde = venta.ventanaDesde?.slice(0, 5) ?? null;
    const hasta = venta.ventanaHasta?.slice(0, 5) ?? null;
    if ((hasta && hasta <= "13:00") || (desde && desde < "12:00")) return true;
  }
  return false;
}

export const ETAPAS_FLUJO = ["Vendida", "Con orden", "Cargada", "En ruta", "Entregada"] as const;

/**
 * Posición dentro del recorrido de 5 etapas (1 a 5) para una orden de transporte.
 */
export function etapaDeOrden(estado: string): {
  etapa: number;
  urgente: boolean;
  cancelada: boolean;
} {
  switch (estado) {
    case "en_bodega":
      return { etapa: 2, urgente: false, cancelada: false };
    case "carga_parcial":
      return { etapa: 3, urgente: true, cancelada: false };
    case "carga_confirmada":
      return { etapa: 3, urgente: false, cancelada: false };
    case "en_ruta":
      return { etapa: 4, urgente: false, cancelada: false };
    case "cerrada":
      return { etapa: 5, urgente: false, cancelada: false };
    case "cancelada":
      return { etapa: 0, urgente: false, cancelada: true };
    default:
      return { etapa: 2, urgente: false, cancelada: false };
  }
}
