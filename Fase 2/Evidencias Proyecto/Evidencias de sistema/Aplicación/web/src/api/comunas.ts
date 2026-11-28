import { peticion } from "./cliente";

export interface ComunaApi {
  id: number;
  nombre: string;
  region: string;
  /** Nombre normalizado por la base de datos: sin tildes, sin mayúsculas, sin espacios sobrantes. */
  clave: string;
  zona: { id: number; nombre: string };
}

/** El contrato dice arreglo; se acepta también `{ datos }`, que es como respondía antes. */
export async function listarComunasApi(): Promise<ComunaApi[]> {
  const respuesta = await peticion<ComunaApi[] | { datos: ComunaApi[] }>("GET", "/v2/comunas");
  return Array.isArray(respuesta) ? respuesta : respuesta.datos;
}
