import { describe, expect, it } from "vitest";
import { MODULOS, ORDEN_AREAS, esModuloConocido, nombreModulo, ordenarIdsModulos } from "./modulos";

describe("módulos", () => {
  it("ordena como el menú lateral (por área), sin importar el orden en que lleguen", () => {
    expect(ordenarIdsModulos(["dashboard", "usuarios", "flota", "ventas"])).toEqual(["ventas", "flota", "dashboard", "usuarios"]);
    expect(ordenarIdsModulos(["roles", "monitoreo", "ordenes", "personal", "bodega"])).toEqual([
      "ordenes",
      "bodega",
      "monitoreo",
      "personal",
      "roles",
    ]);
  });

  it("el orden coincide con las áreas del menú: comercial, operación, flota, control y acceso", () => {
    const todos = MODULOS.map((m) => m.id);
    const areas = ordenarIdsModulos(todos).map((id) => MODULOS.find((m) => m.id === id)!.area);
    expect(areas).toEqual([...areas].sort((a, b) => ORDEN_AREAS.indexOf(a) - ORDEN_AREAS.indexOf(b)));
  });

  it("deja al final, por nombre, los que la web no conoce, y quita repetidos", () => {
    expect(ordenarIdsModulos(["facturacion", "ventas", "auditoria", "ventas"])).toEqual(["ventas", "auditoria", "facturacion"]);
  });

  it("distingue los módulos conocidos y da su nombre legible", () => {
    expect(esModuloConocido("flota")).toBe(true);
    expect(esModuloConocido("facturacion")).toBe(false);
    expect(nombreModulo("flota")).toBe("Gestión de flota");
    expect(nombreModulo("facturacion")).toBe("facturacion");
  });

  it("sin módulos devuelve una lista vacía", () => {
    expect(ordenarIdsModulos([])).toEqual([]);
  });
});
