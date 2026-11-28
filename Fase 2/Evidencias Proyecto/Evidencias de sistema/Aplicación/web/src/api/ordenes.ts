import type {
  AvanceOrden,
  DetalleOrden,
  EventoCarga,
  EtiquetaPosicion,
  GuiaOrden,
  OcupacionCamion,
  OrdenCreada,
  OrdenTransporte,
  PosicionOrden,
} from "../types";
import { peticion } from "./cliente";

type Registro = Record<string, unknown>;

const texto = (valor: unknown): string | null => (valor === null || valor === undefined ? null : String(valor));
const fecha = (valor: unknown): string | null => texto(valor)?.slice(0, 10) ?? null;
const hora = (valor: unknown): string | null => texto(valor)?.slice(0, 5) ?? null;

function avanceDesdeApi(a: Registro | undefined): AvanceOrden {
  return {
    posiciones: Number(a?.posiciones ?? 0),
    cargadas: Number(a?.cargadas ?? 0),
    pendientes: Number(a?.pendientes ?? 0),
    excluidas: Number(a?.excluidas ?? 0),
    bultos: Number(a?.bultos ?? 0),
    bultosCargados: Number(a?.bultosCargados ?? 0),
    porcentaje: Number(a?.porcentaje ?? 0),
  };
}

function ordenDesdeApi(o: Registro): OrdenTransporte {
  const vehiculo = o.vehiculoCarga as Registro | null;
  const asignada = o.asignadaA as Registro | null;
  return {
    id: Number(o.id),
    codigo: String(o.codigo),
    estado: String(o.estado),
    creadaEn: String(o.creada_en),
    cargaConfirmadaEn: texto(o.carga_confirmada_en),
    rutaCodigo: texto(o.rutaCodigo),
    ordenOrigenCodigo: texto(o.ordenOrigenCodigo),
    vehiculoCarga: vehiculo ? { id: Number(vehiculo.id), patente: String(vehiculo.patente) } : null,
    asignadaA: asignada
      ? { id: String(asignada.id), nombre: String(asignada.nombre ?? ""), desde: texto(asignada.desde) }
      : null,
    avance: avanceDesdeApi(o.avance as Registro | undefined),
  };
}

function guiaDesdeApi(g: Registro): GuiaOrden {
  return {
    id: Number(g.id),
    numero: String(g.numero),
    ventaId: Number(g.venta_id),
    cliente: String(g.cliente ?? ""),
    destinatario: texto(g.destinatario),
    direccion: texto(g.direccion_destino),
    comuna: texto(g.comuna_destino),
    telefono: texto(g.telefono_destino),
    fechaDespacho: fecha(g.fecha_programada),
    ventanaDesde: hora(g.ventana_desde),
    ventanaHasta: hora(g.ventana_hasta),
    zona: texto(g.zona),
  };
}

function posicionDesdeApi(p: Registro): PosicionOrden {
  return {
    id: Number(p.id),
    guiaNumero: String(p.guia_numero ?? ""),
    codigoBarras: String(p.codigo_barras ?? ""),
    cantidadBultos: Number(p.cantidad_bultos ?? 0),
    estado: String(p.estado) as PosicionOrden["estado"],
    descripcion: String(p.descripcion ?? ""),
    marcadaEn: texto(p.marcada_en),
    marcadaPor: texto(p.marcada_por_nombre),
    observaciones: texto(p.observaciones),
    fotoUrl: texto(p.foto_url),
  };
}

export interface FiltrosOrdenesApi {
  /** Uno o varios separados por coma. */
  estado?: string;
  codigo?: string;
  /** 'yo', 'nadie' o el id de un usuario. */
  asignada_a?: string;
  /** Solo confiable en rutas ya iniciadas: la API rellena `ruta_id` de la orden al iniciar la ruta. */
  ruta_id?: number;
  pagina?: number;
  /** Máximo 200. */
  tamano?: number;
}

export async function listarOrdenesApi(filtros: FiltrosOrdenesApi = {}): Promise<{ datos: OrdenTransporte[]; total: number }> {
  const respuesta = await peticion<{ datos: Registro[]; total: number }>("GET", "/v2/ordenes", {
    consulta: { ...filtros },
  });
  return { datos: respuesta.datos.map(ordenDesdeApi), total: respuesta.total };
}

function detalleDesdeApi(o: Registro): DetalleOrden {
  const reposicion = o.reposicion as Registro | null | undefined;
  const cancelacion = o.cancelacion as Registro | null | undefined;
  return {
    ...ordenDesdeApi(o),
    guias: ((o.guias ?? []) as Registro[]).map(guiaDesdeApi),
    posiciones: ((o.posiciones ?? []) as Registro[]).map(posicionDesdeApi),
    reposicion: reposicion ? { id: Number(reposicion.id), codigo: String(reposicion.codigo) } : null,
    cancelacion: cancelacion
      ? { motivo: texto(cancelacion.motivo), por: texto(cancelacion.por), en: String(cancelacion.en) }
      : null,
  };
}

/** Acepta el id o el código de la orden. */
export async function obtenerOrdenApi(idOCodigo: number | string): Promise<DetalleOrden> {
  return detalleDesdeApi(await peticion<Registro>("GET", `/v2/ordenes/${encodeURIComponent(String(idOCodigo))}`));
}

/**
 * `POST /v2/ordenes/:id/reposicion`, sin cuerpo. Devuelve la orden nueva con el formato del detalle. No se puede
 * deshacer: una orden admite una sola reposición. Quién puede y sobre qué orden lo decide la base.
 */
export async function generarReposicionApi(ordenId: number): Promise<DetalleOrden> {
  return detalleDesdeApi(await peticion<Registro>("POST", `/v2/ordenes/${ordenId}/reposicion`));
}

export async function eventosOrdenApi(id: number): Promise<EventoCarga[]> {
  const filas = await peticion<Registro[]>("GET", `/v2/ordenes/${id}/eventos`);
  return filas.map((e) => ({
    id: Number(e.id),
    tipo: String(e.tipo),
    ocurridoEn: String(e.ocurrido_en),
    posicionId: Number(e.posicion_id),
    codigoBarras: String(e.codigo_barras ?? ""),
    descripcion: String(e.descripcion ?? ""),
    usuario: String(e.usuario ?? ""),
    observacion: texto(e.observacion),
    evidenciaUrl: texto(e.evidencia_url),
  }));
}

/** `POST /v2/ordenes`: crea la orden con su guía y una posición por línea, cada una con su código de barras. */
export async function generarOrdenApi(ventaId: number): Promise<OrdenCreada> {
  const o = await peticion<Registro>("POST", "/v2/ordenes", { cuerpo: { venta_id: ventaId } });
  return {
    id: Number(o.id),
    codigo: String(o.codigo),
    estado: String(o.estado),
    guia: texto(o.guia),
    posiciones: Number(o.posiciones ?? 0),
    ventaId: Number(o.venta_id),
    codigos: ((o.codigos ?? []) as Registro[]).map(
      (c): EtiquetaPosicion => ({
        posicionId: Number(c.posicion_id),
        descripcion: String(c.descripcion ?? ""),
        codigoBarras: String(c.codigo_barras ?? ""),
      }),
    ),
  };
}

/**
 * `POST /v2/ordenes/:id/cancelar` con `{ motivo }` (hasta 500 caracteres). Deja la orden `cancelada`, sin borrarla, y
 * la venta queda libre para una orden nueva. Responde el detalle completo, ya cancelado. Una sola llamada: no se
 * reintenta.
 */
export async function cancelarOrdenApi(id: number, motivo: string): Promise<DetalleOrden> {
  return detalleDesdeApi(await peticion<Registro>("POST", `/v2/ordenes/${id}/cancelar`, { cuerpo: { motivo } }));
}

/** Despacho o administración (si no, 403). `null` deja la orden sin asignar. Solo mientras está en bodega. */
export function asignarOrdenApi(id: number, usuarioId: string | null): Promise<unknown> {
  return peticion("PATCH", `/v2/ordenes/${id}/asignacion`, { cuerpo: { usuario_id: usuarioId } });
}

/** Lo que devuelven las operaciones de bodega: el avance y, si hay vehículo elegido, su ocupación. */
export interface RespuestaBodegaApi {
  mensaje?: string;
  estado?: string;
  avance: AvanceOrden;
  camion?: OcupacionCamion;
}

async function bodega(ruta: string, cuerpo: unknown): Promise<RespuestaBodegaApi> {
  const r = await peticion<Registro>("POST", ruta, { cuerpo });
  return { ...(r as object), avance: avanceDesdeApi(r.avance as Registro) } as RespuestaBodegaApi;
}

export function elegirVehiculoApi(ordenId: number, vehiculoId: number): Promise<RespuestaBodegaApi> {
  return bodega(`/v2/ordenes/${ordenId}/vehiculo`, { vehiculo_id: vehiculoId });
}

export function escanearApi(ordenId: number, codigoBarras: string): Promise<RespuestaBodegaApi> {
  return bodega(`/v2/ordenes/${ordenId}/escanear`, { codigo_barras: codigoBarras });
}

/** `danada` exige `evidencia_url`; lo valida la API (`FALTA_EVIDENCIA`). */
export function incidenciaApi(
  ordenId: number,
  posicionId: number,
  incidencia: { tipo: "sin_stock" | "danada"; evidencia_url?: string; observacion?: string },
): Promise<RespuestaBodegaApi> {
  return bodega(`/v2/ordenes/${ordenId}/posiciones/${posicionId}/incidencia`, incidencia);
}

/**
 * Devuelve a pendiente una posición ya marcada (cargada, sin stock o dañada) para volver a escanearla. La nota es
 * obligatoria: queda como evento `revertida` en el historial, que no se borra. Solo con la orden en bodega.
 */
export function revertirPosicionApi(ordenId: number, posicionId: number, nota: string): Promise<RespuestaBodegaApi> {
  return bodega(`/v2/ordenes/${ordenId}/posiciones/${posicionId}/revertir`, { nota });
}

/** Completa o parcial lo decide la API según las posiciones. */
export function confirmarCargaApi(ordenId: number): Promise<RespuestaBodegaApi> {
  return bodega(`/v2/ordenes/${ordenId}/confirmar`, {});
}
