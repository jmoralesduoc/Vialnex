import type { DetalleOrden, PosicionOrden } from "../types";

/**
 * Reposición de una carga parcial: qué muestra la pantalla. Quién puede generarla y qué posiciones se arrastran lo
 * decide la base (`crear_reposicion`); aquí solo se decide si tiene sentido ofrecer el botón.
 */

/** Los mismos dos roles que exige `crear_reposicion`. */
const ROLES_REPOSICION = ["despachador", "administrador"];

export function puedeReponer(roles: string[]): boolean {
  return roles.some((r) => ROLES_REPOSICION.includes(r.trim().toLowerCase()));
}

/** Las posiciones que quedaron fuera de la carga. La lista de la confirmación es informativa. */
export function posicionesExcluidas(posiciones: PosicionOrden[]): PosicionOrden[] {
  return posiciones.filter((p) => p.estado === "sin_stock" || p.estado === "danada");
}

/**
 * El código que pondrá la API, para nombrarlo en la confirmación: `left(codigo || '-R', 30)`. Solo se muestra; el
 * código real es el que devuelve la respuesta.
 */
export function codigoReposicion(codigo: string): string {
  return `${codigo}-R`.slice(0, 30);
}

/**
 * Qué va en el lugar del botón:
 * - `enlace`: la orden ya generó su reposición.
 * - `boton`: se puede ofrecer.
 * - `nada`: sin posiciones excluidas, una orden que ya es reposición, una carga que sigue en bodega o una cuenta que no
 *   es de despacho ni administración.
 *
 * En bodega no se ofrece aunque haya excluidas: la carga todavía no se cerró y la base la rechazaría siempre.
 */
export function accionReposicion(
  orden: Pick<DetalleOrden, "estado" | "ordenOrigenCodigo" | "reposicion" | "posiciones">,
  roles: string[],
): "enlace" | "boton" | "nada" {
  if (orden.reposicion) return "enlace";
  if (orden.ordenOrigenCodigo) return "nada";
  if (orden.estado === "en_bodega" || orden.estado === "cancelada") return "nada";
  if (posicionesExcluidas(orden.posiciones).length === 0) return "nada";
  return puedeReponer(roles) ? "boton" : "nada";
}

export interface ErrorReposicion {
  mensaje: string;
  /** `recargar`: el estado real ya cambió y el detalle tiene que ponerse al día. `volver`: la orden no existe. */
  accion: "recargar" | "volver" | null;
}

/** Por el `codigo` de la respuesta, nunca por el texto. Un código desconocido muestra lo que manda la API. */
export function errorReposicion(error: unknown): ErrorReposicion {
  const codigo =
    error instanceof Error && "codigo" in error ? (error as Error & { codigo: string | null }).codigo : null;
  switch (codigo) {
    case "YA_TIENE_REPOSICION":
      return { mensaje: "Esta orden ya generó su reposición.", accion: "recargar" };
    case "NO_ES_CARGA_PARCIAL":
      return { mensaje: "Solo una carga que quedó incompleta genera reposición.", accion: null };
    case "CARGA_INCONSISTENTE":
      return { mensaje: "La carga original todavía tiene posiciones sin marcar.", accion: null };
    case "SIN_PERMISO":
      return { mensaje: "Tu cuenta no puede generar reposiciones: lo hace despacho.", accion: null };
    case "ORDEN_NO_EXISTE":
      return { mensaje: "Esa orden ya no existe.", accion: "volver" };
    case "CODIGO_REPOSICION_EN_USO":
      return { mensaje: "Ya existe una orden con ese código. Avisar a despacho.", accion: null };
    default:
      return {
        mensaje: error instanceof Error && error.message ? error.message : "No se pudo generar la reposición.",
        accion: null,
      };
  }
}
