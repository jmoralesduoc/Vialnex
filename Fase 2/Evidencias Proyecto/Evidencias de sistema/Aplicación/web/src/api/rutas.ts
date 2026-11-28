import type { DetalleRuta, EntregaParada, ParadaRuta, Ruta, UbicacionCamion } from "../types";
import { peticion } from "./cliente";

type Registro = Record<string, unknown>;

const texto = (valor: unknown): string | null => (valor === null || valor === undefined ? null : String(valor));

function base(r: Registro) {
  const vehiculo = (r.vehiculo ?? {}) as Registro;
  const conductor = r.conductor as Registro | null;
  return {
    id: Number(r.id),
    codigo: String(r.codigo),
    estado: String(r.estado) as Ruta["estado"],
    fecha: texto(r.fecha)?.slice(0, 10) ?? "",
    vehiculo: { id: Number(vehiculo.id), patente: String(vehiculo.patente ?? "") },
    conductor: conductor ? { id: String(conductor.id), nombre: String(conductor.nombre ?? "") } : null,
  };
}

function rutaDesdeApi(r: Registro): Ruta {
  return { ...base(r), paradas: Number(r.paradas ?? 0), resueltas: Number(r.resueltas ?? 0) };
}

function entregaDesdeApi(e: Registro | null | undefined): EntregaParada | null {
  if (!e) return null;
  return {
    resultado: e.resultado === "fallida" ? "fallida" : "entregada",
    ocurridoEn: texto(e.ocurridoEn),
    fotoUrl: texto(e.fotoUrl),
    firmaUrl: texto(e.firmaUrl),
    observacion: texto(e.observacion),
    motivo: texto(e.motivo),
    registradaPor: texto(e.registradaPor),
  };
}

function paradaDesdeApi(p: Registro): ParadaRuta {
  const orden = (p.orden ?? {}) as Registro;
  return {
    id: Number(p.id),
    secuencia: Number(p.secuencia),
    resuelta: Boolean(p.resuelta),
    entregada: Boolean(p.entregada),
    guia: texto(p.guia),
    orden: { id: Number(orden.id), codigo: String(orden.codigo ?? "") },
    destinatario: texto(p.destinatario),
    direccion: texto(p.direccion),
    comuna: texto(p.comuna),
    telefono: texto(p.telefono),
    ventanaDesde: texto(p.ventanaDesde)?.slice(0, 5) ?? null,
    ventanaHasta: texto(p.ventanaHasta)?.slice(0, 5) ?? null,
    entrega: entregaDesdeApi(p.entrega as Registro | null | undefined),
  };
}

function detalleDesdeApi(r: Registro): DetalleRuta {
  return {
    ...base(r),
    salidaEn: texto(r.salidaEn),
    cierreEn: texto(r.cierreEn),
    paradas: ((r.paradas ?? []) as Registro[]).map(paradaDesdeApi).sort((a, b) => a.secuencia - b.secuencia),
  };
}

export interface FiltrosRutasApi {
  /** Planificadas y en ruta. */
  abiertas?: boolean;
  estado?: Ruta["estado"];
  /** AAAA-MM-DD */
  fecha?: string;
}

export async function listarRutasApi(filtros: FiltrosRutasApi = {}): Promise<Ruta[]> {
  const respuesta = await peticion<{ datos: Registro[] }>("GET", "/v2/rutas", { consulta: { ...filtros } });
  return respuesta.datos.map(rutaDesdeApi);
}

export async function obtenerRutaApi(id: number): Promise<DetalleRuta> {
  return detalleDesdeApi(await peticion<Registro>("GET", `/v2/rutas/${id}`));
}

export interface NuevaRutaApi {
  vehiculo_id: number;
  conductor_id: number;
  /** AAAA-MM-DD */
  fecha: string;
  /** El orden del arreglo es el recorrido: así quedan las paradas. */
  ordenes: number[];
  /** Si se omite, la API lo arma: RT-<aaaammdd>-<n>. */
  codigo?: string;
}

export async function crearRutaApi(ruta: NuevaRutaApi): Promise<DetalleRuta> {
  return detalleDesdeApi(await peticion<Registro>("POST", "/v2/rutas", { cuerpo: ruta }));
}

/** Se agregan al final del recorrido, en el orden del arreglo. */
export async function agregarOrdenesApi(rutaId: number, ordenes: number[]): Promise<DetalleRuta> {
  return detalleDesdeApi(await peticion<Registro>("POST", `/v2/rutas/${rutaId}/ordenes`, { cuerpo: { ordenes } }));
}

/** La base exige despachador o administrador. */
export async function cerrarRutaApi(rutaId: number): Promise<DetalleRuta> {
  return detalleDesdeApi(await peticion<Registro>("POST", `/v2/rutas/${rutaId}/cerrar`));
}

/**
 * Última posición de cada ruta abierta (solo despacho o administración, desde la web). La API responde un arreglo
 * plano; una ruta abierta que todavía no mandó puntos viene con `lat`, `lng` y `registradaEn` en null: se descarta,
 * y en el mapa ese camión queda «sin señal».
 */
export async function listarUbicacionesApi(): Promise<UbicacionCamion[]> {
  const filas = await peticion<Registro[]>("GET", "/v2/rutas/ubicaciones");
  return filas.flatMap((u): UbicacionCamion[] => {
    // Number(null) daría 0, que en el mapa es un punto real.
    if (u.lat === null || u.lat === undefined || u.lng === null || u.lng === undefined || !u.registradaEn) return [];
    const lat = Number(u.lat);
    const lng = Number(u.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    return [
      {
        patente: String(u.patente ?? ""),
        rutaId: u.rutaId === null || u.rutaId === undefined ? null : Number(u.rutaId),
        lat,
        lng,
        velocidadKmh: u.velocidadKmh === null || u.velocidadKmh === undefined ? null : Number(u.velocidadKmh),
        registradaEn: String(u.registradaEn),
      },
    ];
  });
}
