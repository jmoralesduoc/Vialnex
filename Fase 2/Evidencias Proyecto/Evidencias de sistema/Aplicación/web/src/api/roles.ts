import { peticion } from "./cliente";

export interface RolApi {
  id: number;
  nombre: string;
  descripcion: string | null;
  /** Sirve en la página web. */
  web: boolean;
  /** Deja entrar a la app móvil. */
  movil: boolean;
  /** Pantalla de inicio que abre en la app; null si no define una propia. */
  perfilMovil: string | null;
  /** Cuántas personas tienen el rol. */
  usuarios: number;
  /** Ids del catálogo de módulos de la web; la API solo los guarda. Vacío si el rol no tiene web. */
  modulos: string[];
}

export function listarRolesApi(): Promise<RolApi[]> {
  return peticion<RolApi[]>("GET", "/v2/roles");
}

export interface DatosRolApi {
  nombre: string;
  descripcion: string;
  web: boolean;
  movil: boolean;
  perfilMovil: string | null;
  /** Reemplaza la lista anterior completa. Quitar `web` los vacía en la API. */
  modulos: string[];
}

export function crearRolApi(datos: DatosRolApi): Promise<RolApi> {
  return peticion<RolApi>("POST", "/v2/roles", { cuerpo: datos });
}

/**
 * No hay DELETE a propósito: borrar un rol se lleva las asignaciones de todos los que lo tienen.
 * Para sacarlo de circulación se le quitan `web` y `movil`.
 */
export function modificarRolApi(id: number, datos: Partial<DatosRolApi>): Promise<RolApi> {
  return peticion<RolApi>("PUT", `/v2/roles/${id}`, { cuerpo: datos });
}
