import type { Id } from "./comun";

/** Por qué un camión externo no puede salir a ruta; lo informa el proveedor. */
export type MotivoIndisponibilidad = "falla_mecanica" | "mantencion_proveedor" | "documentos" | "otro";

export const MOTIVOS_INDISPONIBILIDAD: MotivoIndisponibilidad[] = [
  "falla_mecanica",
  "mantencion_proveedor",
  "documentos",
  "otro",
];

export const ETIQUETA_MOTIVO_INDISPONIBILIDAD: Record<MotivoIndisponibilidad, string> = {
  falla_mecanica: "Falla mecánica",
  mantencion_proveedor: "Mantención del proveedor",
  documentos: "Documentos vencidos",
  otro: "Otro",
};

export type EstadoIndisponibilidad = "vigente" | "resuelta";

export const ETIQUETA_ESTADO_INDISPONIBILIDAD: Record<EstadoIndisponibilidad, string> = {
  vigente: "No disponible",
  resuelta: "Resuelta",
};

export interface Indisponibilidad {
  id: Id;
  camionId: Id;
  motivo: MotivoIndisponibilidad;
  detalle: string;
  /** Fecha (AAAA-MM-DD) desde la que el camión no puede salir. */
  desde: string;
  /** Cuándo dice el proveedor que volverá; solo orienta, no cierra nada. */
  regresoEstimado: string | null;
  estado: EstadoIndisponibilidad;
  /** Fecha en que se marcó disponible de nuevo. */
  hasta: string | null;
}

export interface IndisponibilidadInput {
  camionId: Id;
  motivo: MotivoIndisponibilidad;
  detalle: string;
  desde: string;
  regresoEstimado: string | null;
}
