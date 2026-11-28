import type {
  Camion,
  CamionOperacion,
  EstadoCamion,
  Indisponibilidad,
  Proveedor,
  Ruta,
  TipoDocumento,
} from "../types";
import { ordenarIndisponibilidades } from "./disponibilidad";
import { estadoOperativo, estadoVencimiento, type EstadoVencimiento } from "./flota";

export interface DocumentoFicha {
  tipo: TipoDocumento;
  nombre: string;
  /** null: el camión no tiene registrado un documento de este tipo. */
  fecha: string | null;
  estado: EstadoVencimiento | null;
  /** El PDF o la imagen que respalda el documento (relativa al servidor: pasarla por `urlDelServidor`). */
  archivoUrl: string | null;
}

/** Todo lo que se sabe de un camión, reunido desde los distintos módulos. */
export interface FichaCamion {
  camion: Camion;
  proveedor: Proveedor | undefined;
  estado: EstadoCamion;
  /** El conductor de la ruta actual: la API liga conductor y camión en la ruta, no en la flota. */
  conductor: Ruta["conductor"];
  /** La ruta en curso; si no hay, la planificada. */
  rutaActual: Ruta | null;
  rutasCerradas: Ruta[];
  /** Avance de las entregas de hoy, si el camión salió. */
  operacion: CamionOperacion | undefined;
  documentos: DocumentoFicha[];
  indisponibilidades: Indisponibilidad[];
}

export interface DatosFicha {
  rutas: Ruta[];
  operacion: CamionOperacion[];
  indisponibilidades: Indisponibilidad[];
  proveedores: Proveedor[];
}

export function armarFicha(camion: Camion, datos: DatosFicha, hoy: Date = new Date()): FichaCamion {
  const rutas = datos.rutas.filter((r) => String(r.vehiculo.id) === camion.id);
  const rutaActual = rutas.find((r) => r.estado === "en_ruta") ?? rutas.find((r) => r.estado === "planificada") ?? null;

  return {
    camion,
    proveedor: datos.proveedores.find((p) => p.id === camion.proveedorId),
    estado: estadoOperativo(camion, datos.rutas),
    conductor: rutaActual?.conductor ?? null,
    rutaActual,
    rutasCerradas: rutas.filter((r) => r.estado === "cerrada"),
    operacion: datos.operacion.find((o) => o.patente === camion.patente),
    documentos: camion.documentos.map((d) => ({
      tipo: d.tipo,
      nombre: d.nombre,
      fecha: d.fecha,
      estado: d.fecha ? estadoVencimiento(d.fecha, hoy, d.diasAlerta) : null,
      archivoUrl: d.archivoUrl,
    })),
    indisponibilidades: ordenarIndisponibilidades(datos.indisponibilidades.filter((i) => i.camionId === camion.id)),
  };
}

export interface FiltroCamiones {
  texto: string;
  /** Vacío = todos. */
  estado: EstadoCamion | "";
}

/** Busca por patente (o la etiqueta de la API) o por proveedor y, si se pide, por estado real del camión. */
export function filtrarCamiones(
  camiones: Camion[],
  proveedores: Proveedor[],
  rutas: Ruta[],
  filtro: FiltroCamiones,
): Camion[] {
  const buscado = filtro.texto.trim().toLowerCase().replace(/\s+/g, "");
  return camiones.filter((camion) => {
    if (filtro.estado && estadoOperativo(camion, rutas) !== filtro.estado) return false;
    if (!buscado) return true;
    const proveedor = proveedores.find((p) => p.id === camion.proveedorId)?.nombre ?? "";
    return (
      camion.etiqueta.toLowerCase().replace(/\s+/g, "").includes(buscado) ||
      proveedor.toLowerCase().replace(/\s+/g, "").includes(buscado)
    );
  });
}
