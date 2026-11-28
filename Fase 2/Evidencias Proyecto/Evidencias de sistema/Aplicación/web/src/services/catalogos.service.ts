import { listarComunasApi } from "../api/comunas";
import { comunaDesdeApi } from "../lib/comunas";
import type { ComunaZona } from "../types";

let comunasEnMemoria: Promise<ComunaZona[]> | null = null;

/**
 * Las comunas salen de `GET /v2/comunas` y se piden una sola vez por sesión: no es una lista que cambie.
 * Si la API falla no hay respaldo: el error llega a la pantalla y la próxima llamada vuelve a intentar.
 */
export function listarComunas(): Promise<ComunaZona[]> {
  comunasEnMemoria ??= listarComunasApi()
    .then((comunas) => {
      if (comunas.length === 0) throw new Error("El catálogo de comunas llegó vacío.");
      return comunas.map(comunaDesdeApi);
    })
    .catch((error: unknown) => {
      comunasEnMemoria = null;
      throw error;
    });
  return comunasEnMemoria.then((comunas) => [...comunas]);
}
