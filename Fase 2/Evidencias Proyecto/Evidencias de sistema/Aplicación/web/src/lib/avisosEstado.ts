import type { Aviso } from "./avisosNegocio";

/**
 * Lo que cada persona hizo con los avisos de la campana: «visto» (ya lo sabe; no suma al contador) o «descartado»
 * (no quiere verlo). Se guarda en el navegador, por persona: la API no tiene dónde guardarlo.
 */
export type EstadoAviso = "visto" | "descartado";

interface Marca {
  /** Cómo era el aviso cuando se marcó. Si cambia (sube de gravedad o cambia la cantidad), vuelve a salir. */
  firma: string;
  estado: EstadoAviso;
  /** Cuándo se marcó, en ms: sirve para olvidar las marcas de avisos que ya no existen. */
  en: number;
}

export type MarcasAvisos = Record<string, Marca>;

/** Las marcas de un aviso que ya no aparece se olvidan pasado este tiempo. */
const DIAS_VIGENCIA = 30;

const claveAlmacen = (usuarioId: string) => `vialnex.avisos.${usuarioId}`;

/** Gravedad y título, que lleva las cantidades. No el detalle: ahí va el tiempo de espera, que cambia a cada hora. */
export function firmaAviso(aviso: Aviso): string {
  return `${aviso.nivel}|${aviso.titulo}`;
}

export function estadoDe(marcas: MarcasAvisos, aviso: Aviso): EstadoAviso | null {
  const marca = marcas[aviso.id];
  return marca && marca.firma === firmaAviso(aviso) ? marca.estado : null;
}

export function marcar(marcas: MarcasAvisos, aviso: Aviso, estado: EstadoAviso, ahora = Date.now()): MarcasAvisos {
  const actual = estadoDe(marcas, aviso);
  // Un aviso descartado no vuelve a «visto» por tocarlo; y uno visto no cambia si ya lo estaba.
  if (actual === estado || actual === "descartado") return marcas;
  return { ...marcas, [aviso.id]: { firma: firmaAviso(aviso), estado, en: ahora } };
}

/** Devuelve a la lista lo descartado (y lo visto) de estos avisos. */
export function restaurar(marcas: MarcasAvisos, avisos: Aviso[]): MarcasAvisos {
  const siguiente = { ...marcas };
  for (const aviso of avisos) delete siguiente[aviso.id];
  return siguiente;
}

export function olvidarAntiguas(marcas: MarcasAvisos, ahora = Date.now()): MarcasAvisos {
  const limite = ahora - DIAS_VIGENCIA * 24 * 3_600_000;
  return Object.fromEntries(Object.entries(marcas).filter(([, marca]) => marca.en >= limite));
}

export interface AvisosClasificados {
  /** Lo que se muestra: pendientes primero y vistos después. */
  visibles: { aviso: Aviso; visto: boolean }[];
  descartados: Aviso[];
}

export function clasificarAvisos(avisos: Aviso[], marcas: MarcasAvisos): AvisosClasificados {
  const visibles: AvisosClasificados["visibles"] = [];
  const descartados: Aviso[] = [];
  for (const aviso of avisos) {
    const estado = estadoDe(marcas, aviso);
    if (estado === "descartado") descartados.push(aviso);
    else visibles.push({ aviso, visto: estado === "visto" });
  }
  return { visibles, descartados };
}

export function leerMarcas(usuarioId: string): MarcasAvisos {
  try {
    const crudo = localStorage.getItem(claveAlmacen(usuarioId));
    const valor: unknown = crudo ? JSON.parse(crudo) : null;
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) return {};
    return olvidarAntiguas(valor as MarcasAvisos);
  } catch {
    return {};
  }
}

export function guardarMarcas(usuarioId: string, marcas: MarcasAvisos): void {
  try {
    localStorage.setItem(claveAlmacen(usuarioId), JSON.stringify(marcas));
  } catch {
    // Sin almacenamiento las marcas valen solo para esta visita.
  }
}
