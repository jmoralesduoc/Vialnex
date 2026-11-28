import type { Indisponibilidad } from "../types";

/**
 * Sin registros de ejemplo: los camiones vienen de la API y sus ids no se conocen de antemano. Lo que se reporte
 * en la sesión queda en memoria (la disponibilidad no tiene tabla ni endpoint).
 */
export const INDISPONIBILIDADES_INICIALES: Indisponibilidad[] = [];
