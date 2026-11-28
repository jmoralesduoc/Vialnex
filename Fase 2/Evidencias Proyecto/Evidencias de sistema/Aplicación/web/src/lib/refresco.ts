/**
 * Cada cuánto se refrescan solos Monitoreo y el dashboard. Es el único lugar donde se define: para pasarlo a 2 o
 * 5 minutos, cambiar este número.
 */
export const MS_REFRESCO_AUTOMATICO = 60_000;

/**
 * Al volver a la pestaña se refresca de inmediato, salvo que el último refresco haya empezado hace menos que esto:
 * quien salta entre pestañas cada pocos segundos no tiene por qué disparar una carga completa cada vez.
 */
export const MS_MINIMO_ENTRE_REFRESCOS = 10_000;

export interface SituacionRefresco {
  /** `document.visibilityState === "visible"`. */
  visible: boolean;
  /** Hay un refresco que todavía no termina. */
  enVuelo: boolean;
  /** Desde que empezó el último refresco; `Infinity` si nunca hubo uno. */
  msDesdeUltimo: number;
}

/**
 * Le toca al ciclo del intervalo. Se salta si la pestaña no se ve, si el anterior sigue en vuelo (con la API lenta se
 * apilarían) o si hace poco que se refrescó, por ejemplo al volver a la pestaña justo antes de cumplirse el minuto.
 */
export function tocaRefrescoPorIntervalo(s: SituacionRefresco, intervaloMs = MS_REFRESCO_AUTOMATICO): boolean {
  return s.visible && !s.enVuelo && s.msDesdeUltimo >= intervaloMs / 2;
}

/** Al volver a la pestaña. */
export function tocaRefrescoAlVolver(s: SituacionRefresco): boolean {
  return s.visible && !s.enVuelo && s.msDesdeUltimo >= MS_MINIMO_ENTRE_REFRESCOS;
}

/** «hace 12 s», «hace 3 min», «hace 2 h». Menos de 5 segundos es «recién». */
export function textoHace(ms: number): string {
  const segundos = Math.max(0, Math.floor(ms / 1000));
  if (segundos < 5) return "recién";
  if (segundos < 60) return `hace ${segundos} s`;
  const minutos = Math.floor(segundos / 60);
  if (minutos < 60) return `hace ${minutos} min`;
  return `hace ${Math.floor(minutos / 60)} h`;
}
