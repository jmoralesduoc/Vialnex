/**
 * Las tres preguntas de capacidad, y por que son tres.
 *
 * ---------------------------------------------------------------------
 * 1. PESO        ¿aguanta el camion todo esto junto?
 * 2. VOLUMEN     ¿alcanza el espacio para todo esto junto?
 * 3. DIMENSIONES ¿entra ESTA pieza por el furgon?
 * ---------------------------------------------------------------------
 *
 * Las dos primeras son acumuladas: se suman a medida que se escanea.
 * La tercera es por pieza y no se acumula: un bulto de 2,5 m no entra
 * en un furgon de 2,2 m aunque sea el unico que se suba. Es la que
 * detiene la carga en el anden, y la que el volumen no responde: sobra
 * espacio y la pieza igual no pasa.
 *
 * ---------------------------------------------------------------------
 * EL BULTO SE PUEDE GIRAR
 * ---------------------------------------------------------------------
 * Una alfombra de 200 × 30 × 30 entra acostada en un furgon de
 * 340 × 190 × 200, aunque su "largo" sea mayor que el ancho del
 * camion. Comparar largo con largo, ancho con ancho y alto con alto
 * rechazaria esa alfombra, y seria un rechazo falso.
 *
 * La comprobacion correcta: ordenar las tres medidas del bulto de mayor
 * a menor, ordenar las tres del camion igual, y comparar una a una. Eso
 * es exactamente "existe alguna forma de girarlo para que entre".
 *
 * Lo que NO cubre: apilar. El sistema no sabe que va encima de que, asi
 * que el volumen es una cota optimista —un camion nunca se llena al
 * 100%, siempre queda aire entre las cajas.
 *
 * ---------------------------------------------------------------------
 * DE DONDE SALEN LAS MEDIDAS
 * ---------------------------------------------------------------------
 * De detalle_ventas, y son POR UNIDAD. No es una suposicion: la funcion
 * clasificar_tramo de la base clasifica una unidad por su lado mayor y
 * su peso, y cotizar_producto multiplica la tarifa por `cantidad`. Asi
 * que el peso de una posicion es peso_kg × cantidad.
 *
 * El limite conocido: si seis sillas vienen en dos cajas, las medidas
 * guardadas son las de UNA SILLA, no las de la caja. La comprobacion
 * por pieza usa el unico dato dimensional que el sistema tiene.
 */

/** Lo que ocupa una posicion de la orden. */
export interface Pieza {
  descripcion: string;
  largoCm: number;
  anchoCm: number;
  altoCm: number;
  pesoKg: number;
  cantidad: number;
}

/** Lo que aguanta el camion. Cualquiera puede venir sin cargar. */
export interface Capacidad {
  capacidadKg: number | null;
  capacidadM3: number | null;
  largoCm: number | null;
  anchoCm: number | null;
  altoCm: number | null;
}

/** Peso total de una posicion: el de una unidad por cuantas van. */
export function pesoDe(p: Pieza): number {
  return p.pesoKg * p.cantidad;
}

/** Volumen total en m³. Las medidas vienen en cm. */
export function volumenDe(p: Pieza): number {
  return (p.largoCm * p.anchoCm * p.altoCm * p.cantidad) / 1_000_000;
}

/**
 * ¿Entra una pieza en el espacio de carga, girandola como sea?
 *
 * `null` cuando no se puede saber: el vehiculo no tiene dimensiones
 * cargadas. No es lo mismo que "no entra", y quien llama tiene que
 * distinguirlo —rechazar por falta de dato maestro es detener la
 * bodega por un problema de la oficina.
 */
export function cabePorDimensiones(p: Pieza, v: Capacidad): boolean | null {
  if (v.largoCm == null || v.anchoCm == null || v.altoCm == null) return null;

  const bulto = [p.largoCm, p.anchoCm, p.altoCm].sort((a, b) => b - a);
  const hueco = [v.largoCm, v.anchoCm, v.altoCm].sort((a, b) => b - a);

  return bulto.every((medida, i) => medida <= hueco[i]);
}

/** Redondeo a dos decimales, para no mostrar 17.000000000000004 kg. */
const dos = (n: number) => Math.round(n * 100) / 100;

export interface Ocupacion {
  pesoKg: number;
  volumenM3: number;
  capacidadKg: number | null;
  capacidadM3: number | null;
  /** 0 a 100. null cuando el vehiculo no tiene esa capacidad cargada. */
  porcentajePeso: number | null;
  porcentajeVolumen: number | null;
  /** true cuando ya se paso de alguna de las dos. */
  excedido: boolean;
  /** Que no se pudo comprobar, para que la pantalla lo diga. */
  sinDatos: string[];
}

/**
 * Cuanto lleva el camion y cuanto le queda.
 *
 * Se calcula sobre las piezas YA CARGADAS, no sobre toda la orden: lo
 * que esta sin stock o dañado no sube al camion.
 */
export function ocupacion(cargadas: Pieza[], v: Capacidad): Ocupacion {
  const pesoKg = dos(cargadas.reduce((s, p) => s + pesoDe(p), 0));
  const volumenM3 = dos(cargadas.reduce((s, p) => s + volumenDe(p), 0));

  const sinDatos: string[] = [];
  if (v.capacidadKg == null) sinDatos.push('capacidad en kilos');
  if (v.capacidadM3 == null) sinDatos.push('capacidad en m³');
  if (v.largoCm == null || v.anchoCm == null || v.altoCm == null) {
    sinDatos.push('dimensiones del furgón');
  }

  const porcentajePeso =
    v.capacidadKg == null ? null : Math.round((pesoKg / v.capacidadKg) * 100);
  const porcentajeVolumen =
    v.capacidadM3 == null ? null : Math.round((volumenM3 / v.capacidadM3) * 100);

  return {
    pesoKg,
    volumenM3,
    capacidadKg: v.capacidadKg,
    capacidadM3: v.capacidadM3,
    porcentajePeso,
    porcentajeVolumen,
    excedido:
      (v.capacidadKg != null && pesoKg > v.capacidadKg) ||
      (v.capacidadM3 != null && volumenM3 > v.capacidadM3),
    sinDatos,
  };
}

/** En kilos y metros cubicos, redondeado, para los mensajes. */
export const kg = (n: number) => `${dos(n)} kg`;
export const m3 = (n: number) => `${dos(n)} m³`;
export const cm = (p: Pieza) => `${p.largoCm}×${p.anchoCm}×${p.altoCm} cm`;
