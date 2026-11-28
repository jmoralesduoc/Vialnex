import { diasParaVencimiento, textoVencimiento, type DocumentoPendiente } from "./flota";
import { formatearFecha } from "./formato";

/** Hasta cuántos días antes del vencimiento un aviso se considera urgente. */
export const DIAS_AVISO_URGENTE = 7;

/** De más a menos grave: vencido (rojo), vence esta semana (naranja) y vence en el mes (amarillo). */
export type GravedadAviso = "vencido" | "urgente" | "proximo";

export const ETIQUETA_GRAVEDAD: Record<GravedadAviso, string> = {
  vencido: "Vencido",
  urgente: "Vence esta semana",
  proximo: "Por vencer",
};

const ORDEN_GRAVEDAD: GravedadAviso[] = ["vencido", "urgente", "proximo"];

export function gravedadAviso(d: DocumentoPendiente, hoy: Date = new Date()): GravedadAviso {
  const dias = diasParaVencimiento(d.fecha, hoy);
  if (dias < 0) return "vencido";
  return dias <= DIAS_AVISO_URGENTE ? "urgente" : "proximo";
}

/** Los más graves primero; dentro de cada nivel, el que vence antes (o venció hace más tiempo). */
export function ordenarAvisos(pendientes: DocumentoPendiente[], hoy: Date = new Date()): DocumentoPendiente[] {
  return [...pendientes].sort(
    (a, b) =>
      ORDEN_GRAVEDAD.indexOf(gravedadAviso(a, hoy)) - ORDEN_GRAVEDAD.indexOf(gravedadAviso(b, hoy)) ||
      diasParaVencimiento(a.fecha, hoy) - diasParaVencimiento(b.fecha, hoy),
  );
}

/** El nivel más grave entre los avisos, o null si no hay ninguno. */
export function gravedadMaxima(pendientes: DocumentoPendiente[], hoy: Date = new Date()): GravedadAviso | null {
  return ORDEN_GRAVEDAD.find((g) => pendientes.some((d) => gravedadAviso(d, hoy) === g)) ?? null;
}

/** «Revisión técnica: vence en 16 días (05-11-2026)». */
export function detalleAvisoDocumento(d: DocumentoPendiente, hoy: Date = new Date()): string {
  return `${d.nombre}: ${textoVencimiento(d.fecha, hoy).toLowerCase()} (${formatearFecha(d.fecha)})`;
}
