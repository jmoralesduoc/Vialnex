import { subirArchivoApi } from "../api/archivos";
import {
  historialDocumentosApi,
  listarTiposDocumentoApi,
  registrarDocumentoApi,
  type DocumentoHistorialApi,
} from "../api/documentacionVehicular";
import { listarVehiculosApi } from "../api/vehiculos";
import { FICHAS_SIMULADAS } from "../data/flota";
import { documentosDelCamion } from "../lib/documentosVehiculo";
import { normalizarPatente } from "../lib/flota";
import type { Camion, EstadoCamion, FichaCamionInput, TipoDocumento, TipoDocumentoVehiculo } from "../types";
import { buscarProveedorPorId } from "./proveedores.service";

/**
 * Los camiones vienen de `GET /v2/vehiculos` (todos, no solo los operativos) y sus documentos de
 * `documentacion-vehicular`. Lo que todavía no tiene API —proveedor y si el proveedor avisó que no puede salir— se
 * guarda aquí, en memoria, por patente.
 */
const fichas = new Map<string, FichaCamionInput>(
  Object.entries(FICHAS_SIMULADAS).map(([patente, ficha]) => [normalizarPatente(patente), structuredClone(ficha)]),
);
const noDisponibles = new Set<string>();

/** Un 403 de documentación (un rol que ve la flota pero no los documentos) no impide ver los camiones. */
function sinPermiso(e: unknown): boolean {
  return e instanceof Error && "estado" in e && (e as { estado: number }).estado === 403;
}

export async function listarTiposDocumento(): Promise<TipoDocumentoVehiculo[]> {
  try {
    return await listarTiposDocumentoApi();
  } catch (e) {
    if (sinPermiso(e)) return [];
    throw e;
  }
}

async function historialSiSePuede(vehiculoId: number): Promise<DocumentoHistorialApi[]> {
  try {
    return await historialDocumentosApi(vehiculoId);
  } catch (e) {
    if (sinPermiso(e)) return [];
    throw e;
  }
}

async function leerCamiones(): Promise<Camion[]> {
  const [vehiculos, tipos] = await Promise.all([listarVehiculosApi(true), listarTiposDocumento()]);
  const historiales = tipos.length > 0 ? await Promise.all(vehiculos.map((v) => historialSiSePuede(v.id))) : [];
  return vehiculos.map((v, i) => {
    const patente = normalizarPatente(v.patente);
    return {
      id: String(v.id),
      patente: v.patente,
      etiqueta: v.etiqueta,
      estadoApi: v.estado,
      capacidadKg: v.capacidadKg,
      capacidadM3: v.capacidadM3,
      proveedorId: fichas.get(patente)?.proveedorId ?? null,
      estado: noDisponibles.has(patente) ? "no_disponible" : "en_bodega",
      documentos: documentosDelCamion(tipos, historiales[i] ?? []),
    };
  });
}

// Una sola lectura compartida durante unos segundos: varias pantallas y servicios piden la flota a la vez, y cada
// lectura hace una llamada de historial por camión.
const VIGENCIA_MS = 5000;
let enCurso: { promesa: Promise<Camion[]>; hasta: number } | null = null;

export async function listarCamiones(): Promise<Camion[]> {
  if (!enCurso || Date.now() > enCurso.hasta) {
    const promesa = leerCamiones();
    enCurso = { promesa, hasta: Date.now() + VIGENCIA_MS };
    promesa.catch(() => {
      if (enCurso?.promesa === promesa) enCurso = null;
    });
  }
  const camiones = await enCurso.promesa;
  // Lo simulado (proveedor, no disponible) puede cambiar dentro de la vigencia: se vuelve a leer siempre.
  return camiones.map((c) => {
    const patente = normalizarPatente(c.patente);
    return {
      ...c,
      proveedorId: fichas.get(patente)?.proveedorId ?? null,
      estado: noDisponibles.has(patente) ? "no_disponible" : "en_bodega",
      documentos: c.documentos.map((d) => ({ ...d })),
    };
  });
}

function olvidarCamiones() {
  enCurso = null;
}

/** Lo usa el módulo de disponibilidad: es quien registra cuándo un camión no puede salir y cuándo vuelve. */
export async function establecerEstadoCamion(camion: Camion, estado: EstadoCamion): Promise<void> {
  const patente = normalizarPatente(camion.patente);
  if (estado === "no_disponible") noDisponibles.add(patente);
  else noDisponibles.delete(patente);
}

export interface DocumentoARegistrar {
  tipo: TipoDocumento;
  vigenteDesde: string;
  venceEn: string;
  archivo: File;
  numeroDocumento?: string;
  entidadEmisora?: string;
  observaciones?: string;
}

/**
 * Registra o renueva un documento: primero sube el archivo (`POST /v2/archivos`) y luego registra el documento con
 * la URL que devolvió. Renovar no borra el anterior; queda en el historial. Las fechas y permisos los valida la API.
 */
export async function registrarDocumento(camionId: string, documento: DocumentoARegistrar): Promise<void> {
  const subido = await subirArchivoApi(documento.archivo);
  const opcional = (valor?: string) => (valor && valor.trim() ? valor.trim() : undefined);
  await registrarDocumentoApi(camionId, {
    tipo_codigo: documento.tipo,
    vigente_desde: documento.vigenteDesde,
    vence_en: documento.venceEn,
    archivo_url: subido.url,
    numero_documento: opcional(documento.numeroDocumento),
    entidad_emisora: opcional(documento.entidadEmisora),
    observaciones: opcional(documento.observaciones),
  });
  olvidarCamiones();
}

/** Guarda lo simulado del camión: el proveedor. La patente, la capacidad y los documentos son de la API. */
export async function actualizarFichaCamion(camion: Camion, input: FichaCamionInput): Promise<void> {
  if (input.proveedorId && !buscarProveedorPorId(input.proveedorId)) throw new Error("Proveedor no encontrado.");
  fichas.set(normalizarPatente(camion.patente), { proveedorId: input.proveedorId || null });
}
