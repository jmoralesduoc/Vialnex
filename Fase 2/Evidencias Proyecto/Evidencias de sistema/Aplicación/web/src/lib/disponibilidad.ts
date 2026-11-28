import type { TonoChip } from "../components/ui/StatusChip";
import type {
  Camion,
  EstadoIndisponibilidad,
  Indisponibilidad,
  IndisponibilidadInput,
  Ruta,
} from "../types";
import { camionesDisponibles, documentosPendientes, estadoOperativo } from "./flota";

/** Fecha local como AAAA-MM-DD, el mismo formato que usan las fechas de la flota. */
export function fechaIso(fecha: Date = new Date()): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

export function tonoEstadoIndisponibilidad(estado: EstadoIndisponibilidad): TonoChip {
  return estado === "vigente" ? "advertencia" : "exito";
}

/** Motivo por el que no se puede reportar el camión como no disponible, o null si se puede. */
export function motivoNoReportar(
  camion: Camion | undefined,
  rutas: Ruta[],
  todas: Indisponibilidad[],
): string | null {
  if (!camion) return "Elige un camión.";
  if (rutas.some((r) => r.estado === "en_ruta" && String(r.vehiculo.id) === camion.id)) {
    return `El camión ${camion.patente} está en ruta. Repórtalo cuando termine su ruta.`;
  }
  if (camion.estado === "no_disponible" || todas.some((i) => i.camionId === camion.id && i.estado === "vigente")) {
    return `El camión ${camion.patente} ya figura como no disponible.`;
  }
  return null;
}

export function errorReporte(input: IndisponibilidadInput): string | null {
  if (!input.desde) return "Indica desde cuándo no está disponible.";
  if (input.motivo === "otro" && !input.detalle.trim()) return "Con el motivo «Otro» el detalle es obligatorio.";
  if (input.regresoEstimado && input.regresoEstimado < input.desde) {
    return "El regreso estimado no puede ser anterior a la fecha de inicio.";
  }
  return null;
}

export interface ResumenDisponibilidad {
  noDisponibles: number;
  disponibles: number;
  documentosVencidos: number;
  documentosPorVencer: number;
}

export function resumenDisponibilidad(camiones: Camion[], rutas: Ruta[], hoy: Date = new Date()): ResumenDisponibilidad {
  const pendientes = documentosPendientes(camiones, hoy);
  return {
    noDisponibles: camiones.filter((c) => estadoOperativo(c, rutas) === "no_disponible").length,
    disponibles: camionesDisponibles(camiones, rutas).length,
    documentosVencidos: pendientes.filter((d) => d.estado === "vencido").length,
    documentosPorVencer: pendientes.filter((d) => d.estado === "por_vencer").length,
  };
}

/** Las vigentes primero (las más antiguas arriba) y luego las resueltas, las más recientes primero. */
export function ordenarIndisponibilidades(lista: Indisponibilidad[]): Indisponibilidad[] {
  return [...lista].sort((a, b) => {
    if (a.estado !== b.estado) return a.estado === "vigente" ? -1 : 1;
    if (a.estado === "resuelta") return (b.hasta ?? "").localeCompare(a.hasta ?? "");
    return a.desde.localeCompare(b.desde);
  });
}
