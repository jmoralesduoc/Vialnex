import type { OpcionResumen } from "../components/ui/FiltrosResumen";
import type { TonoChip } from "../components/ui/StatusChip";
import { ETIQUETA_ESTADO_CAMION, type Camion, type EstadoCamion, type Ruta, type TipoDocumento } from "../types";

export const DIAS_AVISO_VENCIMIENTO = 30;

export type EstadoVencimiento = "vigente" | "por_vencer" | "vencido";

const MS_POR_DIA = 24 * 60 * 60 * 1000;

function fechaLocal(fechaIso: string): Date {
  const [anio, mes, dia] = fechaIso.split("-").map(Number);
  return new Date(anio!, mes! - 1, dia!);
}

/** Días que faltan para el vencimiento; negativo si ya venció. */
export function diasParaVencimiento(fechaIso: string, hoy: Date = new Date()): number {
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((fechaLocal(fechaIso).getTime() - inicioHoy.getTime()) / MS_POR_DIA);
}

/** `diasAviso`: la anticipación del tipo de documento según el catálogo de la API; sin ella, 30 días. */
export function estadoVencimiento(
  fechaIso: string,
  hoy: Date = new Date(),
  diasAviso: number | null = DIAS_AVISO_VENCIMIENTO,
): EstadoVencimiento {
  const dias = diasParaVencimiento(fechaIso, hoy);
  if (dias < 0) return "vencido";
  if (dias <= (diasAviso ?? DIAS_AVISO_VENCIMIENTO)) return "por_vencer";
  return "vigente";
}

export const ETIQUETA_ESTADO_VENCIMIENTO: Record<EstadoVencimiento, string> = {
  vigente: "Vigente",
  por_vencer: "Por vencer",
  vencido: "Vencido",
};

export function tonoEstadoVencimiento(estado: EstadoVencimiento): TonoChip {
  switch (estado) {
    case "vigente":
      return "exito";
    case "por_vencer":
      return "advertencia";
    case "vencido":
      return "peligro";
  }
}

/** «Vence en 10 días», «Vence hoy» o «Venció hace 16 días». */
export function textoVencimiento(fechaIso: string, hoy: Date = new Date()): string {
  const dias = diasParaVencimiento(fechaIso, hoy);
  if (dias < 0) return `Venció hace ${-dias} ${dias === -1 ? "día" : "días"}`;
  if (dias === 0) return "Vence hoy";
  return `Vence en ${dias} ${dias === 1 ? "día" : "días"}`;
}

export function tonoEstadoCamion(estado: EstadoCamion): TonoChip {
  switch (estado) {
    case "en_ruta":
      return "info";
    case "en_bodega":
      return "neutro";
    case "no_disponible":
      return "advertencia";
  }
}

export function normalizarPatente(patente: string): string {
  return patente.trim().toUpperCase().replace(/\s+/g, "");
}

/** Una ruta planificada o en curso con ese camión. */
const rutaAbiertaDe = (camion: Camion, rutas: Ruta[]) =>
  rutas.find((r) => r.estado !== "cerrada" && String(r.vehiculo.id) === camion.id);

/**
 * Estado real del camión. No disponible si la API no lo tiene operativo o si el proveedor avisó que no puede salir;
 * si no, sale de las rutas de la API: en ruta si tiene una en curso, y si no, en bodega.
 */
export function estadoOperativo(camion: Camion, rutas: Ruta[]): EstadoCamion {
  if (camion.estadoApi !== "operativo" || camion.estado === "no_disponible") return "no_disponible";
  const enCurso = rutas.some((r) => r.estado === "en_ruta" && String(r.vehiculo.id) === camion.id);
  return enCurso ? "en_ruta" : "en_bodega";
}

/** Camiones que se pueden ofrecer para una ruta nueva: disponibles y sin una ruta abierta. Quien decide es la API. */
export function camionesDisponibles(camiones: Camion[], rutas: Ruta[]): Camion[] {
  return camiones.filter((c) => estadoOperativo(c, rutas) !== "no_disponible" && !rutaAbiertaDe(c, rutas));
}

export function contarPorEstado(camiones: Camion[], rutas: Ruta[]): Record<EstadoCamion, number> {
  const conteo: Record<EstadoCamion, number> = { en_ruta: 0, en_bodega: 0, no_disponible: 0 };
  for (const camion of camiones) conteo[estadoOperativo(camion, rutas)] += 1;
  return conteo;
}

/** Filtro de los contadores de la flota: un estado del camión, «vencidos» (algún documento vencido) o todos (""). */
export type FiltroFlota = EstadoCamion | "vencidos" | "";

/** Cuántos camiones hay en cada filtro, sobre toda la flota. */
export function contarFlota(camiones: Camion[], rutas: Ruta[]): Record<FiltroFlota, number> {
  const total: Record<FiltroFlota, number> = { "": camiones.length, en_ruta: 0, en_bodega: 0, no_disponible: 0, vencidos: 0 };
  for (const camion of camiones) {
    total[estadoOperativo(camion, rutas)] += 1;
    if (peorEstadoDocumentos(camion) === "vencido") total.vencidos += 1;
  }
  return total;
}

/** Las opciones de los contadores, en el orden en que se muestran. */
export function opcionesFiltroFlota(conteos: Record<FiltroFlota, number>): OpcionResumen<FiltroFlota>[] {
  return [
    { valor: "", etiqueta: "Todos", cuantos: conteos[""] },
    { valor: "en_ruta", etiqueta: ETIQUETA_ESTADO_CAMION.en_ruta, cuantos: conteos.en_ruta },
    { valor: "en_bodega", etiqueta: ETIQUETA_ESTADO_CAMION.en_bodega, cuantos: conteos.en_bodega },
    { valor: "no_disponible", etiqueta: ETIQUETA_ESTADO_CAMION.no_disponible, cuantos: conteos.no_disponible, alerta: true },
    { valor: "vencidos", etiqueta: "Documentos vencidos", cuantos: conteos.vencidos, alerta: true },
  ];
}

export function coincideConFiltroFlota(camion: Camion, rutas: Ruta[], filtro: FiltroFlota): boolean {
  if (filtro === "") return true;
  if (filtro === "vencidos") return peorEstadoDocumentos(camion) === "vencido";
  return estadoOperativo(camion, rutas) === filtro;
}

export interface DocumentoPendiente {
  camion: Camion;
  tipo: TipoDocumento;
  /** El nombre del tipo según el catálogo de la API. */
  nombre: string;
  fecha: string;
  estado: Exclude<EstadoVencimiento, "vigente">;
}

/** Documentos vencidos o por vencer, en el orden de la flota y luego el de los documentos. Uno sin fecha no cuenta. */
export function documentosPendientes(camiones: Camion[], hoy: Date = new Date()): DocumentoPendiente[] {
  const pendientes: DocumentoPendiente[] = [];
  for (const camion of camiones) {
    for (const d of camion.documentos) {
      if (!d.fecha) continue;
      const estado = estadoVencimiento(d.fecha, hoy, d.diasAlerta);
      if (estado !== "vigente") pendientes.push({ camion, tipo: d.tipo, nombre: d.nombre, fecha: d.fecha, estado });
    }
  }
  return pendientes;
}

/** El peor estado entre los documentos con fecha: sirve para un único indicador por fila. Sin fechas, «vigente». */
export function peorEstadoDocumentos(camion: Camion, hoy: Date = new Date()): EstadoVencimiento {
  const estados = camion.documentos.flatMap((d) => (d.fecha ? [estadoVencimiento(d.fecha, hoy, d.diasAlerta)] : []));
  if (estados.includes("vencido")) return "vencido";
  if (estados.includes("por_vencer")) return "por_vencer";
  return "vigente";
}

/**
 * Texto para agregar al nombre del camión en una lista desplegable, donde no caben colores ni chips:
 * « · ⚠ 1 documento vencido» o « · ⚠ 2 por vencer». Vacío si todo está vigente.
 */
export function marcaDocumentos(camion: Camion, hoy: Date = new Date()): string {
  const pendientes = documentosPendientes([camion], hoy);
  const vencidos = pendientes.filter((d) => d.estado === "vencido").length;
  if (vencidos > 0) return ` · ⚠ ${vencidos} ${vencidos === 1 ? "documento vencido" : "documentos vencidos"}`;
  const porVencer = pendientes.length;
  if (porVencer > 0) return ` · ⚠ ${porVencer} por vencer`;
  return "";
}
