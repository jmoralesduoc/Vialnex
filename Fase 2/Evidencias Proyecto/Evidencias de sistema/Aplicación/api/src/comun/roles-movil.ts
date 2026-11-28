/**
 * Qué hace que un rol sea móvil.
 *
 * ---------------------------------------------------------------------
 * ANTES ERA EL NOMBRE. AHORA ES UNA COLUMNA.
 * ---------------------------------------------------------------------
 * Hasta la petición 14, "este rol es móvil" se decidía por el sufijo
 * `/Movil` en el nombre. Ese sufijo era carga estructural en tres
 * lugares —esta API, el disparador un_solo_rol_movil y la página web— y
 * chocaba de frente con las funciones del esquema, que esperan los
 * nombres sin sufijo: registrar_carga pide `'bodega'` y registrar_entrega
 * pide `'transporte'`. Comprobado en una réplica: con el rol llamado
 * `bodega/Movil`, registrar_carga responde «Usuario sin acceso
 * autorizado a bodega móvil».
 *
 * Ahora el significado vive en `roles.movil` y `roles.perfil_movil`, y
 * nadie tiene que acordarse de una convención de nombres.
 *
 * Quedan dos preguntas distintas, y son distintas a propósito:
 *
 *   movil         ¿puede entrar a la aplicación?
 *   perfil_movil  ¿qué pantalla de inicio abre?
 *
 * `administrador` responde sí a la primera y nada a la segunda: puede
 * trabajar en la app pero no define una pantalla propia. Por eso la
 * regla de «un solo rol móvil» cuenta perfiles, no accesos; si contara
 * accesos, un administrador que además sea bodeguero quedaría
 * rechazado.
 */

/** Un rol tal como lo devuelve la base. */
export interface RolBase {
  nombre: string;
  movil?: boolean | null;
  perfil_movil?: string | null;
}

/** `true` si el rol habilita la aplicación móvil. */
export function esRolMovil(rol: RolBase): boolean {
  return rol.movil === true;
}

/** El perfil de pantalla, o null si el rol no define ninguno. */
export function perfilDe(rol: RolBase): string | null {
  return rol.perfil_movil ?? null;
}
