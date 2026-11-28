import { describe, expect, it } from "vitest";
import type { Bodeguero, OrdenTransporte, Venta } from "../types";
import {
  cargaPorBodeguero,
  estaEnBodega,
  etapaDeOrden,
  opcionesDeAsignacion,
  ordenarVentasDespacho,
  ventaTienePlazoEncima,
} from "./bodega";
import { folioDeVenta, formatearVentana } from "./formato";

const BODEGUEROS: Bodeguero[] = [
  { id: "11", nombre: "Pedro Muñoz", activo: true },
  { id: "12", nombre: "Camila Rojas", activo: true },
];

function orden(asignadaA: string | null, bultos: number, cargados = 0, estado = "en_bodega"): OrdenTransporte {
  return {
    estado,
    asignadaA: asignadaA ? { id: asignadaA, nombre: "", desde: null } : null,
    avance: { bultos, bultosCargados: cargados },
  } as unknown as OrdenTransporte;
}

describe("cargaPorBodeguero", () => {
  it("cuenta las órdenes en bodega asignadas a cada uno y los bultos que les faltan, según la API", () => {
    const ordenes = [orden("11", 10, 4), orden("11", 2), orden("12", 5, 5), orden(null, 9)];
    expect(cargaPorBodeguero(BODEGUEROS, ordenes).map((c) => [c.bodeguero.nombre, c.ordenes, c.bultos])).toEqual([
      ["Pedro Muñoz", 2, 8],
      ["Camila Rojas", 1, 0],
    ]);
  });

  it("las órdenes que ya salieron de bodega no cuentan", () => {
    const ordenes = [orden("11", 5, 5, "carga_confirmada"), orden("11", 5, 0, "cerrada")];
    expect(cargaPorBodeguero(BODEGUEROS, ordenes).map((c) => c.ordenes)).toEqual([0, 0]);
  });

  it("solo una orden en bodega se puede reasignar", () => {
    expect(estaEnBodega(orden(null, 1))).toBe(true);
    expect(estaEnBodega(orden(null, 1, 0, "carga_parcial"))).toBe(false);
  });
});

describe("opcionesDeAsignacion", () => {
  const bodegueros: Bodeguero[] = [
    { id: "1", nombre: "Ana", activo: true },
    { id: "2", nombre: "Eva", activo: false },
  ];

  it("ofrece solo a los activos", () => {
    expect(opcionesDeAsignacion(bodegueros, null)).toEqual([{ valor: "1", etiqueta: "Ana" }]);
  });

  it("mantiene al actual aunque esté inactivo o ya no sea bodeguero", () => {
    expect(opcionesDeAsignacion(bodegueros, "2").map((o) => o.etiqueta)).toEqual(["Ana", "Eva (inactivo)"]);
    expect(opcionesDeAsignacion(bodegueros, "9").map((o) => o.etiqueta)).toEqual(["Ana", "Ya no es bodeguero"]);
  });
});

describe("despacho: ventana horaria, folio y orden de la cola", () => {
  it("formatea la ventana horaria como 09–12, 14–18 o libre", () => {
    expect(formatearVentana("09:00", "12:00")).toBe("09–12");
    expect(formatearVentana("14:00", "18:00")).toBe("14–18");
    expect(formatearVentana("09:30", "12:00")).toBe("09:30–12");
    expect(formatearVentana(null, null)).toBe("libre");
  });

  it("extrae el folio de origen cuando viene en observaciones", () => {
    expect(folioDeVenta({ id: 41, observaciones: "Folio de origen: VT-03000" })).toBe("VT-03000");
    expect(folioDeVenta({ id: 41, observaciones: null })).toBe("#41");
  });

  it("ordena las ventas por fecha de despacho y ventana horaria (acotadas antes que libre)", () => {
    const v = (id: number, fechaDespacho: string | null, ventanaDesde: string | null): Venta =>
      ({ id, fechaDespacho, ventanaDesde, ventanaHasta: null }) as unknown as Venta;
    const ordenadas = ordenarVentasDespacho([
      v(1, "2026-10-25", null),
      v(2, "2026-10-24", "14:00"),
      v(3, "2026-10-24", "09:00"),
      v(4, "2026-10-24", null),
    ]);
    expect(ordenadas.map((x) => x.id)).toEqual([3, 2, 4, 1]);
  });

  it("marca con plazo encima solo las atrasadas o del día con ventana AM", () => {
    expect(ventaTienePlazoEncima({ fechaDespacho: "2026-10-23", ventanaDesde: null, ventanaHasta: null }, "2026-10-24")).toBe(true);
    expect(ventaTienePlazoEncima({ fechaDespacho: "2026-10-24", ventanaDesde: "09:00", ventanaHasta: "12:00" }, "2026-10-24")).toBe(true);
    expect(ventaTienePlazoEncima({ fechaDespacho: "2026-10-24", ventanaDesde: "14:00", ventanaHasta: "18:00" }, "2026-10-24")).toBe(false);
    expect(ventaTienePlazoEncima({ fechaDespacho: "2026-10-25", ventanaDesde: "09:00", ventanaHasta: "12:00" }, "2026-10-24")).toBe(false);
  });

  it("ubica cada estado de orden en la barra de 5 etapas", () => {
    expect(etapaDeOrden("en_bodega")).toEqual({ etapa: 2, urgente: false, cancelada: false });
    expect(etapaDeOrden("carga_parcial")).toEqual({ etapa: 3, urgente: true, cancelada: false });
    expect(etapaDeOrden("en_ruta")).toEqual({ etapa: 4, urgente: false, cancelada: false });
    expect(etapaDeOrden("cerrada")).toEqual({ etapa: 5, urgente: false, cancelada: false });
  });
});
