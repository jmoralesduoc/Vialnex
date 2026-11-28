import { listarPersonasBodega } from "./personal.service";
import type { Bodeguero } from "../types";

/**
 * Los bodegueros son usuarios con rol bodega (`GET /v2/personal`). Incluye a los inactivos para rotular
 * órdenes antiguas; quien asigna filtra por `activo`. Si no puede entrar o no tiene la app móvil, no puede cargar:
 * la API no deja asignárselas, así que tampoco se ofrecen.
 *
 * El id es el de la cuenta (`usuarioId`), no el de la ficha: es el que recibe la asignación y el que trae
 * `asignadaA`. Una ficha sin cuenta no puede tener órdenes y no se lista.
 */
export async function listarBodegueros(): Promise<Bodeguero[]> {
  const personas = await listarPersonasBodega(true);
  return personas.flatMap((p) =>
    p.usuarioId === null
      ? []
      : [{ id: p.usuarioId, nombre: p.nombre, activo: p.activo && p.puedeEntrar && p.accesoMovil }],
  );
}
