import type { TipoDocumento, TipoDocumentoVehiculo } from "../types";
import { peticion } from "./cliente";

type Registro = Record<string, unknown>;

const texto = (valor: unknown): string | null => (valor === null || valor === undefined ? null : String(valor));
const fecha = (valor: unknown): string | null => texto(valor)?.slice(0, 10) ?? null;

/** Una fila del historial (`GET …/vehiculos/:id/historial`), con las columnas que selecciona la API. */
export interface DocumentoHistorialApi {
  id: number;
  tipo: TipoDocumento;
  nombre: string;
  vigenteDesde: string | null;
  venceEn: string | null;
  archivoUrl: string | null;
  numeroDocumento: string | null;
  entidadEmisora: string | null;
  anulado: boolean;
  registradoEn: string | null;
}

/** `GET /v2/documentacion-vehicular/tipos`, solo los activos (los inactivos no admiten documentos nuevos). */
export async function listarTiposDocumentoApi(): Promise<TipoDocumentoVehiculo[]> {
  const filas = await peticion<Registro[]>("GET", "/v2/documentacion-vehicular/tipos");
  return filas
    .filter((t) => t.activo !== false)
    .map((t) => ({
      codigo: String(t.codigo),
      nombre: String(t.nombre ?? t.codigo),
      obligatorio: Boolean(t.obligatorio),
      diasAlerta: t.dias_alerta === null || t.dias_alerta === undefined ? null : Number(t.dias_alerta),
    }));
}

/**
 * `GET /v2/documentacion-vehicular/vehiculos/:id/historial`: todos los documentos del camión, incluidos los
 * renovados y los anulados, del más reciente al más antiguo (por `vigente_desde` y luego `id`). Máximo 100.
 */
export async function historialDocumentosApi(vehiculoId: string | number): Promise<DocumentoHistorialApi[]> {
  const filas = await peticion<Registro[]>("GET", `/v2/documentacion-vehicular/vehiculos/${vehiculoId}/historial`, {
    consulta: { limit: 100 },
  });
  return filas.map((d) => ({
    id: Number(d.id),
    tipo: String(d.tipo_vehiculo_codigo),
    nombre: String(d.tipo ?? d.tipo_vehiculo_codigo),
    vigenteDesde: fecha(d.vigente_desde),
    venceEn: fecha(d.vence_en),
    archivoUrl: texto(d.archivo_url),
    numeroDocumento: texto(d.numero_documento),
    entidadEmisora: texto(d.entidad_emisora),
    anulado: Boolean(d.anulado),
    registradoEn: texto(d.registrado_en),
  }));
}

export interface DocumentoNuevoApi {
  tipo_codigo: TipoDocumento;
  vigente_desde: string;
  vence_en: string;
  /** Obligatorio: la URL que devolvió `POST /v2/archivos`. */
  archivo_url: string;
  numero_documento?: string;
  entidad_emisora?: string;
  observaciones?: string;
}

/** `POST /v2/documentacion-vehicular/vehiculos/:id/documentos`. Renovar no borra el anterior: queda en el historial. */
export function registrarDocumentoApi(vehiculoId: string | number, documento: DocumentoNuevoApi): Promise<unknown> {
  return peticion("POST", `/v2/documentacion-vehicular/vehiculos/${vehiculoId}/documentos`, { cuerpo: documento });
}
