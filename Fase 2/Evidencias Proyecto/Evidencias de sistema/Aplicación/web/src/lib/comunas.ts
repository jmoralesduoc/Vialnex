import type { ComunaApi } from "../api/comunas";
import type { ComunaZona } from "../types";

/**
 * Solo para comparar lo que escribe la persona con `clave`, que ya viene normalizada de la base. Misma
 * normalización que la base: no se inventa otra, porque dos criterios distintos dejan a la web y a la base en desacuerdo.
 */
export function claveComuna(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function comunaDesdeApi(c: ComunaApi): ComunaZona {
  return {
    comuna: c.nombre,
    clave: c.clave,
    zonaNombre: c.zona.nombre,
  };
}

export function buscarComuna(comunas: ComunaZona[], texto: string): ComunaZona | undefined {
  const clave = claveComuna(texto);
  return comunas.find((c) => c.clave === clave);
}
