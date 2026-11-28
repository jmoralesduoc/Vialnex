import { describe, expect, it } from "vitest";
import { OPERACION_DE_PRUEBA } from "./monitoreo.fixture";
import { RUTAS_DE_PRUEBA } from "./flota.fixture";
import type { Ruta, Venta } from "../types";
import {
  avanceEntregas,
  cierresPorDia,
  facturacionPorZona,
  facturacionTotal,
  avanceRutas,
  pedidosPorEstado,
  ventasSinOrden,
} from "./dashboard";

function venta(estado: string, zona: string, neto: number): Venta {
  return { estado, zona, neto } as Venta;
}

const ventas = [
  venta("registrada", "RM urbana", 10000),
  venta("registrada", "Región", 30000),
  venta("confirmada", "RM urbana", 5000),
  venta("entregada", "RM periférica", 8000),
];

describe("dashboard", () => {
  it("cuenta las ventas por estado: los conocidos aunque estén en cero, y luego los nuevos de la API", () => {
    expect(pedidosPorEstado([]).map((d) => [d.clave, d.valor])).toEqual([
      ["registrada", 0],
      ["confirmada", 0],
      ["anulada", 0],
    ]);
    expect(pedidosPorEstado(ventas).map((d) => [d.etiqueta, d.valor])).toEqual([
      ["Registrada", 2],
      ["Confirmada", 1],
      ["Anulada", 0],
      ["Entregada", 1],
    ]);
  });

  it("suma los netos de la API por zona y en total", () => {
    expect(facturacionPorZona(ventas).map((d) => [d.etiqueta, d.valor])).toEqual([
      ["Región", 30000],
      ["RM periférica", 8000],
      ["RM urbana", 15000],
    ]);
    expect(facturacionTotal(ventas)).toBe(53000);
  });

  it("cuenta las ventas que esperan su orden", () => {
    expect(ventasSinOrden(ventas)).toBe(2);
  });

  it("mide las paradas con resultado de las rutas abiertas, contra su total", () => {
    const datos = avanceRutas(RUTAS_DE_PRUEBA);
    expect(datos).toHaveLength(RUTAS_DE_PRUEBA.filter((r) => r.estado !== "cerrada").length);
    expect(datos[0]).toMatchObject({ etiqueta: "RT-20261018-1 · BBCR-45", valor: 4, tope: 6 });
  });

  it("calcula el avance de entregas por camión", () => {
    const datos = avanceEntregas(OPERACION_DE_PRUEBA);
    for (const dato of datos) expect(dato.valor).toBeLessThanOrEqual(dato.tope!);
  });
});

describe("cierresPorDia", () => {
  const ruta = (fecha: string, estado = "cerrada") => ({ fecha, estado }) as Ruta;

  it("cuenta las rutas cerradas de cada día, con los días vacíos en cero", () => {
    const hoy = new Date(2026, 9, 31);
    const filas = cierresPorDia([ruta("2026-10-31"), ruta("2026-10-31"), ruta("2026-10-29"), ruta("2026-10-20"), ruta("2026-10-30", "en_ruta")], 3, hoy);
    expect(filas.map((f) => [f.clave, f.valor])).toEqual([
      ["2026-10-29", 1],
      ["2026-10-30", 0],
      ["2026-10-31", 2],
    ]);
  });

  it("cruza el cambio de mes", () => {
    expect(cierresPorDia([], 2, new Date(2026, 10, 1)).map((f) => f.clave)).toEqual(["2026-10-31", "2026-11-01"]);
  });
});
