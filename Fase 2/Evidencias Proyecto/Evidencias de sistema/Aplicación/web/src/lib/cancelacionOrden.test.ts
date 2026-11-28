import { describe, expect, it } from "vitest";
import { motivoCancelacionValido, ofrecerCancelacion } from "./cancelacionOrden";

const base = { estado: "en_bodega", rutaCodigo: null, ordenOrigenCodigo: null };

describe("ofrecerCancelacion", () => {
  it("se ofrece a despacho y administración con la orden en bodega, sin ruta y sin posiciones conocidas", () => {
    expect(ofrecerCancelacion(base, ["despachador"])).toBe(true);
    expect(ofrecerCancelacion(base, ["Administrador"])).toBe(true);
  });

  it("no se ofrece a otros roles", () => {
    expect(ofrecerCancelacion(base, ["bodega", "vendedor"])).toBe(false);
  });

  it("solo en bodega: no con la carga confirmada, parcial, por revisar ni después", () => {
    for (const estado of ["carga_confirmada", "carga_parcial", "por_revisar", "en_ruta", "cerrada", "cancelada"]) {
      expect(ofrecerCancelacion({ ...base, estado }, ["despachador"])).toBe(false);
    }
  });

  it("no se ofrece con ruta ni a una reposición", () => {
    expect(ofrecerCancelacion({ ...base, rutaCodigo: "RT-1" }, ["despachador"])).toBe(false);
    expect(ofrecerCancelacion({ ...base, ordenOrigenCodigo: "OT-1" }, ["despachador"])).toBe(false);
  });

  it("en el detalle exige todas las posiciones pendientes", () => {
    const pendientes = [{ estado: "pendiente" as const }, { estado: "pendiente" as const }];
    expect(ofrecerCancelacion({ ...base, posiciones: pendientes }, ["despachador"])).toBe(true);
    for (const estado of ["cargada", "sin_stock", "danada"] as const) {
      expect(ofrecerCancelacion({ ...base, posiciones: [...pendientes, { estado }] }, ["despachador"])).toBe(false);
    }
  });
});

describe("motivoCancelacionValido", () => {
  it("pide que no venga vacío", () => {
    expect(motivoCancelacionValido("   ")).toBe(false);
    expect(motivoCancelacionValido("Cliente anuló la compra")).toBe(true);
  });
});
