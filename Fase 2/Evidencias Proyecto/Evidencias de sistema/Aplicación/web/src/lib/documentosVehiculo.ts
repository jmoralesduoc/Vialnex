import type { DocumentoHistorialApi } from "../api/documentacionVehicular";
import type { DocumentoCamion, TipoDocumentoVehiculo } from "../types";

/**
 * Quién puede registrar o renovar documentos: la API deja escribir solo a administración y jefatura de flota
 * (despacho solo lee). Aquí solo sirve para no mostrar botones que darían 403; si igual llega, se muestra su mensaje.
 */
const ROLES_ESCRITURA_DOCUMENTOS = ["administrador", "jefe_flota"];

export function puedeEditarDocumentos(roles: string[]): boolean {
  return roles.some((r) => ROLES_ESCRITURA_DOCUMENTOS.includes(r.trim().toLowerCase().replace(/\/web$/, "")));
}

/**
 * Un documento por tipo del catálogo, en su orden: el último registrado sin anular (el historial ya viene del más
 * reciente al más antiguo). Si el camión no tiene ninguno de un tipo, ese tipo queda sin fecha ni archivo.
 */
export function documentosDelCamion(tipos: TipoDocumentoVehiculo[], historial: DocumentoHistorialApi[]): DocumentoCamion[] {
  return tipos.map((t) => {
    const vigente = historial.find((d) => d.tipo === t.codigo && !d.anulado);
    return {
      tipo: t.codigo,
      nombre: t.nombre,
      diasAlerta: t.diasAlerta,
      id: vigente?.id ?? null,
      vigenteDesde: vigente?.vigenteDesde ?? null,
      fecha: vigente?.venceEn ?? null,
      archivoUrl: vigente?.archivoUrl ?? null,
    };
  });
}

export interface FormularioDocumento {
  tipo: string;
  vigenteDesde: string;
  venceEn: string;
  archivo: File | null;
}

/** Solo que lo obligatorio no venga vacío; las fechas y el archivo los valida la API. */
export function faltaEnDocumento(f: FormularioDocumento): string | null {
  if (!f.tipo) return "Elige el documento.";
  if (!f.vigenteDesde) return "Falta la fecha desde la que rige.";
  if (!f.venceEn) return "Falta la fecha de vencimiento.";
  if (!f.archivo) return "Adjunta el documento (PDF o imagen).";
  return null;
}
