import type { Id } from "./comun";

/** Transportista dueño de uno o más camiones de la flota. */
export interface Proveedor {
  id: Id;
  nombre: string;
  /** Persona con quien se conversa. */
  contacto: string;
  correo: string;
  telefono: string;
}

export interface ProveedorInput {
  nombre: string;
  contacto: string;
  correo: string;
  telefono: string;
}

export type MedioAviso = "correo" | "whatsapp";

export const ETIQUETA_MEDIO_AVISO: Record<MedioAviso, string> = {
  correo: "correo",
  whatsapp: "WhatsApp",
};

/**
 * Constancia de que alguien abrió el aviso para un proveedor. La web no envía nada por sí sola: abre el correo o
 * WhatsApp con el mensaje armado, así que esto registra la intención, no la entrega.
 */
export interface AvisoProveedor {
  id: Id;
  proveedorId: Id;
  medio: MedioAviso;
  /** Fecha y hora ISO en que se abrió el aviso. */
  fecha: string;
  /** Cuántos documentos pendientes incluía el mensaje. */
  documentos: number;
}
