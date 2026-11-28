/**
 * La franja de entrega de una parada: AM, PM o libre.
 *
 * No hay una columna 'prioridad' en la base, y no hace falta: el
 * compromiso con el cliente son las dos horas que ya guarda la venta
 * —ventana_desde y ventana_hasta—, y la franja se deduce de ellas.
 * Una columna aparte seria el mismo dato escrito dos veces, con la
 * posibilidad de que digan cosas distintas.
 *
 * El corte es el mediodia:
 *
 *   AM     tiene que estar entregada antes de las 13:00
 *   PM     no se puede entregar antes de las 13:00
 *   libre  cualquier hora del dia
 *
 * Una ventana que cruza el mediodia (09:00 a 18:00, que es lo que deja
 * el valor por omision de la carga) es libre: no restringe nada.
 */
export type Franja = 'AM' | 'PM' | 'libre';

const MEDIODIA = '13:00:00';

/** Normaliza '9:00' y '09:00' a '09:00:00' para poder comparar texto. */
function aHora(v: any): string | null {
  if (!v) return null;
  const t = String(v).trim();
  const p = t.split(':');
  if (p.length < 2) return null;
  const hh = p[0].padStart(2, '0');
  const mm = (p[1] ?? '00').padStart(2, '0');
  const ss = (p[2] ?? '00').padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function franjaDe(desde: any, hasta: any): Franja {
  const d = aHora(desde);
  const h = aHora(hasta);
  if (h && h <= MEDIODIA) return 'AM';
  if (d && d >= MEDIODIA) return 'PM';
  return 'libre';
}

/**
 * Si un orden propuesto respeta las franjas.
 *
 * La unica regla es que ninguna PM quede antes de una AM. Las libres
 * van donde el conductor quiera: ese es justamente el margen que se le
 * esta dando para que arme su recorrido como le acomode.
 *
 * Devuelve null si el orden sirve, o el motivo si no.
 */
export function revisarFranjas(
  paradas: { id: number; franja: Franja; cliente?: string }[],
): string | null {
  let vistaPm: { id: number; cliente?: string } | null = null;

  for (const p of paradas) {
    if (p.franja === 'PM') {
      vistaPm = p;
      continue;
    }
    if (p.franja === 'AM' && vistaPm) {
      return (
        `«${p.cliente ?? 'Una parada'}» es de la mañana y quedó después ` +
        `de «${vistaPm.cliente ?? 'una parada'}», que es de la tarde.`
      );
    }
  }
  return null;
}

/**
 * Un orden sugerido, agrupando por comuna.
 *
 * ADVERTENCIA, y hay que decirla donde el conductor la lea: esto NO es
 * una ruta optima. Optimizar de verdad necesita las coordenadas de
 * cada direccion y la distancia entre ellas, y el proyecto no tiene ni
 * GPS ni geocodificacion. Lo unico que se puede afirmar sin eso es que
 * las entregas de una misma comuna conviene hacerlas seguidas, porque
 * evita volver a cruzar la ciudad.
 *
 * Respeta las franjas: primero las AM, despues las libres, al final
 * las PM, y dentro de cada bloque agrupadas por comuna.
 */
export function sugerirOrden<T extends { comuna?: string; franja: Franja }>(
  paradas: T[],
): T[] {
  const peso = (f: Franja) => (f === 'AM' ? 0 : f === 'libre' ? 1 : 2);

  // Las comunas se ordenan por cuantas paradas tiene cada una: la que
  // concentra mas entregas primero, que es donde mas se aprovecha ir
  // una sola vez.
  const cuantas = new Map<string, number>();
  for (const p of paradas) {
    const c = p.comuna ?? '';
    cuantas.set(c, (cuantas.get(c) ?? 0) + 1);
  }

  return [...paradas].sort((a, b) => {
    const pf = peso(a.franja) - peso(b.franja);
    if (pf !== 0) return pf;

    const ca = a.comuna ?? '';
    const cb = b.comuna ?? '';
    if (ca !== cb) {
      const d = (cuantas.get(cb) ?? 0) - (cuantas.get(ca) ?? 0);
      if (d !== 0) return d;
      return ca.localeCompare(cb);
    }
    return 0;
  });
}
