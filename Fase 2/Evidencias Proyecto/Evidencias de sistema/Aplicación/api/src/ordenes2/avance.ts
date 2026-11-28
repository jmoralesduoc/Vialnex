/**
 * El avance de la carga de una orden, en un solo lugar.
 *
 * Estaba calculado en dos: el listado y el detalle lo armaban en
 * 'ordenes2.service.armarOrden', y las respuestas de escanear,
 * marcar una incidencia y cerrar lo armaban otra vez en
 * 'bodega.service.resumen'. Al agregarle campos a uno, el otro quedo
 * sin ellos y la app veia el avance completo al abrir la orden pero
 * incompleto despues de cada escaneo.
 */
export interface Totales {
  posiciones: number;
  cargadas: number;
  pendientes: number;
  /** Las dos exclusiones juntas. Se conserva por compatibilidad. */
  excluidas: number;
  /**
   * Las dos por separado. 'excluidas' las sumaba, y la aplicacion no
   * podia distinguir un producto que no estaba de uno que llego roto:
   * son dos problemas distintos y los resuelve gente distinta.
   */
  sinStock: number;
  danadas: number;
  bultos: number;
  bultosCargados: number;
}

export interface Avance extends Totales {
  /**
   * 0 a 100, redondeado. Una orden sin posiciones es 0, no NaN.
   *
   * Se mide en POSICIONES porque esa es la unidad de trabajo del
   * bodeguero: un escaneo es una posicion, lleve los bultos que lleve.
   */
  porcentaje: number;
  /** El mismo avance medido en bultos, para la carga del camion. */
  porcentajeBultos: number;
  /**
   * Si la carga se puede cerrar: al menos una cargada y ninguna
   * pendiente. Cerrar sin ninguna cargada responde 409
   * NINGUNA_CARGADA, asi que la pantalla no tiene que adivinarlo.
   */
  cerrable: boolean;
  /** Ni cargada ni pendiente: todo quedo excluido, no subio nada. */
  sinCarga: boolean;
  /**
   * Bultos que todavia no suben al camion. Es el numero que el
   * bodeguero mira para saber cuanto le falta: las posiciones cuentan
   * escaneos, los bultos cuentan trabajo.
   */
  bultosPendientes: number;
}

export function calcularAvance(t: Partial<Totales>): Avance {
  const n = (v: any) => Number(v ?? 0);
  const sinStock = n(t.sinStock);
  const danadas = n(t.danadas);
  const totales: Totales = {
    posiciones: n(t.posiciones),
    cargadas: n(t.cargadas),
    pendientes: n(t.pendientes),
    // Si quien llama solo trae el total junto, se respeta; si trae las
    // dos partes, se suman. Asi la vista de Bernardo y la consulta
    // propia pueden convivir sin que ninguna mienta.
    excluidas: t.excluidas != null ? n(t.excluidas) : sinStock + danadas,
    sinStock,
    danadas,
    bultos: n(t.bultos),
    bultosCargados: n(t.bultosCargados),
  };

  return {
    ...totales,
    porcentaje:
      totales.posiciones === 0
        ? 0
        : Math.round((totales.cargadas / totales.posiciones) * 100),
    porcentajeBultos:
      totales.bultos === 0
        ? 0
        : Math.round((totales.bultosCargados / totales.bultos) * 100),
    cerrable: totales.cargadas > 0 && totales.pendientes === 0,
    sinCarga: totales.cargadas === 0 && totales.pendientes === 0,
    bultosPendientes: Math.max(0, totales.bultos - totales.bultosCargados),
  };
}
