/**
 * Token con que se inyecta el pool de conexiones.
 *
 * Va en su propio archivo a propósito: si se declara dentro de
 * base-datos.module.ts, el módulo importa al servicio y el servicio
 * importa al módulo, y Nest falla al arrancar con
 * "CircularDependencyException".
 */
export const POOL_PG = 'POOL_PG';
