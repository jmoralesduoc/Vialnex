import { ESTADOS_VENTA, etiquetaEstadoVenta } from "./estados";
import type { CamionOperacion, Ruta, Venta } from "../types";

export interface DatoBarra {
  clave: string;
  etiqueta: string;
  valor: number;
  /** Valor que representa el 100 % de la barra; si falta, se usa el máximo de la serie. */
  tope?: number;
}

/** Una barra por estado de venta: primero los conocidos (aunque estén en cero) y después los que mande la API. */
export function pedidosPorEstado(ventas: Venta[]): DatoBarra[] {
  const conteo = new Map<string, number>(ESTADOS_VENTA.map((estado) => [estado, 0]));
  for (const venta of ventas) conteo.set(venta.estado, (conteo.get(venta.estado) ?? 0) + 1);
  return [...conteo].map(([estado, valor]) => ({ clave: estado, etiqueta: etiquetaEstadoVenta(estado), valor }));
}

/** Suma de los netos que calculó la API, por la zona que la API le asignó a cada venta. */
export function facturacionPorZona(ventas: Venta[]): DatoBarra[] {
  const porZona = new Map<string, number>();
  for (const venta of ventas) {
    const zona = venta.zona || "Sin zona";
    porZona.set(zona, (porZona.get(zona) ?? 0) + venta.neto);
  }
  return [...porZona]
    .sort(([a], [b]) => a.localeCompare(b, "es"))
    .map(([zona, valor]) => ({ clave: zona, etiqueta: zona, valor }));
}

export function facturacionTotal(ventas: Venta[]): number {
  return ventas.reduce((total, venta) => total + venta.neto, 0);
}

/**
 * Paradas con resultado frente al total de cada ruta abierta. «Con resultado» incluye las entregas fallidas:
 * no es lo mismo que entregadas.
 */
export function avanceRutas(rutas: Ruta[]): DatoBarra[] {
  return rutas
    .filter((ruta) => ruta.estado !== "cerrada")
    .map((ruta) => ({
      clave: String(ruta.id),
      etiqueta: `${ruta.codigo} · ${ruta.vehiculo.patente}`,
      valor: ruta.resueltas,
      tope: ruta.paradas,
    }));
}

export function avanceEntregas(camiones: CamionOperacion[]): DatoBarra[] {
  return camiones
    .filter((camion) => camion.bultosTotales > 0)
    .map((camion) => ({
      clave: camion.patente,
      etiqueta: `${camion.patente} · ${camion.ruta}`,
      valor: camion.bultosEntregados,
      tope: camion.bultosTotales,
    }));
}

/** Ventas que todavía esperan su orden de transporte. */
export function ventasSinOrden(ventas: Venta[]): number {
  return ventas.filter((venta) => venta.estado === "registrada").length;
}

function fechaLocal(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

/** Rutas cerradas por día en los últimos `dias` días, del más antiguo a hoy; los días sin cierres van en cero. */
export function cierresPorDia(rutas: Ruta[], dias: number, hoy: Date = new Date()): DatoBarra[] {
  const conteo = new Map<string, number>();
  for (let i = dias - 1; i >= 0; i--) {
    conteo.set(fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i)), 0);
  }
  for (const ruta of rutas) {
    if (ruta.estado === "cerrada" && conteo.has(ruta.fecha)) conteo.set(ruta.fecha, (conteo.get(ruta.fecha) ?? 0) + 1);
  }
  return [...conteo].map(([fecha, valor]) => ({ clave: fecha, etiqueta: fecha, valor }));
}

/** Bultos en paradas entregadas y totales de los camiones de Monitoreo (ver `lib/monitoreo.ts`). */
export function totalBultos(camiones: CamionOperacion[]): { entregados: number; totales: number } {
  return camiones.reduce(
    (suma, camion) => ({ entregados: suma.entregados + camion.bultosEntregados, totales: suma.totales + camion.bultosTotales }),
    { entregados: 0, totales: 0 },
  );
}
