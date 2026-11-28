/**
 * El recorrido de una ruta nueva es el orden de las órdenes: se manda tal cual a `POST /v2/rutas` y así quedan
 * las paradas. Estas funciones solo reordenan la lista; no deciden nada del negocio.
 */

/** Mueve el elemento `indice` una posición arriba (-1) o abajo (+1). Fuera de rango, la lista queda igual. */
export function mover<T>(lista: T[], indice: number, delta: -1 | 1): T[] {
  const destino = indice + delta;
  if (indice < 0 || indice >= lista.length || destino < 0 || destino >= lista.length) return lista;
  const copia = [...lista];
  [copia[indice], copia[destino]] = [copia[destino]!, copia[indice]!];
  return copia;
}

/** Agrega al final si no estaba. */
export function agregar<T>(lista: T[], elemento: T, mismo: (a: T, b: T) => boolean): T[] {
  return lista.some((x) => mismo(x, elemento)) ? lista : [...lista, elemento];
}
