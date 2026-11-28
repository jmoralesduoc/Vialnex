import type { Venta } from "../types";

/** Motivos que ofrece la web al anular una venta. El primero es el que viene elegido. */
export const MOTIVOS_ANULACION = [
  { valor: "cliente_desistio", etiqueta: "El cliente desistió" },
  { valor: "error_de_registro", etiqueta: "Error al registrar la venta" },
  { valor: "duplicada", etiqueta: "Venta duplicada" },
  { valor: "no_se_puede_despachar", etiqueta: "No se puede despachar" },
  { valor: "otro", etiqueta: "Otro motivo" },
];

/** Una venta ya anulada no se anula de nuevo, y una con orden de transporte ya salió de ventas hacia despacho. */
export function puedeAnularse(venta: Pick<Venta, "estado" | "orden">): boolean {
  return venta.estado !== "anulada" && !venta.orden;
}
