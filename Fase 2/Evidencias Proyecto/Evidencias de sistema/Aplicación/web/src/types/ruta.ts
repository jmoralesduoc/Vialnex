import type { Id } from "./comun";

export type EstadoRuta = "planificada" | "en_ruta" | "cerrada";

export const ETIQUETA_ESTADO_RUTA: Record<EstadoRuta, string> = {
  planificada: "Planificada",
  en_ruta: "En ruta",
  cerrada: "Cerrada",
};

/** Una ruta en `GET /v2/rutas`. El conductor va por id, no por nombre. */
export interface Ruta {
  id: number;
  codigo: string;
  estado: EstadoRuta;
  /** AAAA-MM-DD */
  fecha: string;
  vehiculo: { id: number; patente: string };
  conductor: { id: Id; nombre: string } | null;
  paradas: number;
  /** Paradas con resultado registrado, entregadas o no: una resuelta puede ser una entrega fallida. */
  resueltas: number;
}

/** Lo que registró el conductor al resolver una parada. La foto va siempre; la firma, solo si se entregó algo. */
export interface EntregaParada {
  resultado: "entregada" | "fallida";
  ocurridoEn: string | null;
  /** Relativas al servidor: para mostrarlas, pasarlas por `urlDelServidor`. */
  fotoUrl: string | null;
  firmaUrl: string | null;
  observacion: string | null;
  /** Motivo del catálogo; solo en las fallidas. */
  motivo: string | null;
  registradaPor: string | null;
}

/** Una parada del recorrido (`GET /v2/rutas/:id`), en el orden de `secuencia`. */
export interface ParadaRuta {
  id: number;
  secuencia: number;
  /** Ya tiene resultado (entrega o entrega fallida). */
  resuelta: boolean;
  /** El resultado fue entrega. */
  entregada: boolean;
  guia: string | null;
  orden: { id: number; codigo: string };
  destinatario: string | null;
  direccion: string | null;
  comuna: string | null;
  telefono: string | null;
  ventanaDesde: string | null;
  ventanaHasta: string | null;
  /** `null` si no tiene resultado o si la API todavía no manda la evidencia. */
  entrega: EntregaParada | null;
}

export interface DetalleRuta extends Omit<Ruta, "paradas" | "resueltas"> {
  salidaEn: string | null;
  cierreEn: string | null;
  paradas: ParadaRuta[];
}

/** Una orden de la API que puede ir en una ruta, con su destino (sale del detalle de la orden). */
export interface OrdenParaRuta {
  id: number;
  codigo: string;
  estado: string;
  cliente: string;
  comuna: string;
  bultos: number;
  /** El camión en que se cargó en bodega: la ruta sale en ese camión. */
  vehiculo: { id: number; patente: string } | null;
}
