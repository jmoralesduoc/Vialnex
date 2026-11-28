import { describe, expect, it } from "vitest";
import { esErrorDeConfiguracion, mensajeDeError, mensajeErrorApi } from "./erroresApi";

describe("mensajeErrorApi", () => {
  it("nombra la comuna que no existe", () => {
    expect(mensajeErrorApi("COMUNA_NO_EXISTE", "x", { comuna: "Maipuu" })).toBe(
      "La comuna Maipuu no existe. Revisa cómo está escrita.",
    );
    expect(mensajeErrorApi("COMUNA_NO_EXISTE", "x", {}, { comuna: "Ñunoa" })).toBe(
      "La comuna Ñunoa no existe. Revisa cómo está escrita.",
    );
  });

  it("nombra el producto que supera las medidas; con varios y sin dato de la API usa el motivo", () => {
    expect(mensajeErrorApi("SIN_TRAMO", "x", { producto: "Sofá" })).toBe("El producto Sofá supera las medidas máximas.");
    expect(mensajeErrorApi("SIN_TRAMO", "x", {}, { productos: ["Sofá"] })).toBe("El producto Sofá supera las medidas máximas.");
    expect(mensajeErrorApi("SIN_TRAMO", "Sofá: 400 cm", {}, { productos: ["Sofá", "Mesa"] })).toBe(
      "Un producto supera las medidas máximas. Sofá: 400 cm",
    );
  });

  it("separa la falta de tarifa (configuración) de la falta de tramo (archivo)", () => {
    expect(mensajeErrorApi("SIN_TARIFA", "x", { zona: "Región", tramo: "XL" })).toBe("No hay tarifa configurada para Región + XL.");
    expect(esErrorDeConfiguracion("SIN_TARIFA")).toBe(true);
    expect(esErrorDeConfiguracion("SIN_TRAMO")).toBe(false);
  });

  it("traduce los demás códigos y deja el motivo de la API si el código es desconocido", () => {
    expect(mensajeErrorApi("VENTA_SIN_PRODUCTOS", "x")).toBe("La venta no trae productos.");
    expect(mensajeErrorApi("VENTA_YA_TIENE_ORDEN", "x")).toBe("Esta venta ya tiene su orden.");
    expect(mensajeErrorApi("CODIGO_REPETIDO", "x")).toBe("Ese código de barras ya existe.");
    expect(mensajeErrorApi("OTRO", "Texto de la API")).toBe("Texto de la API");
    expect(mensajeErrorApi(null, "Texto de la API")).toBe("Texto de la API");
  });
});

describe("mensajeDeError", () => {
  const errorApi = (estado: number, mensaje: string, codigo: string | null, cuerpo: unknown = {}) =>
    Object.assign(new Error(mensaje), { estado, codigo, cuerpo, mensajes: [mensaje] });

  it("un 403 muestra lo que dice la API, sin reglas de permisos propias", () => {
    expect(mensajeDeError(errorApi(403, "Necesitas el rol despachador.", null))).toBe("Necesitas el rol despachador.");
  });

  it("usa el código y los datos del cuerpo del error", () => {
    expect(mensajeDeError(errorApi(409, "Conflict", "VENTA_YA_TIENE_ORDEN"))).toBe("Esta venta ya tiene su orden.");
    expect(mensajeDeError(errorApi(422, "x", "COMUNA_NO_EXISTE", { codigo: "COMUNA_NO_EXISTE", comuna: "Atlantis" }))).toBe(
      "La comuna Atlantis no existe. Revisa cómo está escrita.",
    );
  });

  it("SIN_RUTA como comodín (422) muestra el motivo de la API; como 404 sigue siendo «no existe»", () => {
    expect(mensajeDeError(errorApi(422, "El conductor no está disponible.", "SIN_RUTA"))).toBe("El conductor no está disponible.");
    expect(mensajeDeError(errorApi(404, "x", "SIN_RUTA"))).toBe("Esa ruta no existe.");
  });

  it("un error común muestra su mensaje", () => {
    expect(mensajeDeError(new Error("Sin conexión"))).toBe("Sin conexión");
    expect(mensajeDeError("raro", {}, "Falló")).toBe("Falló");
  });
});

describe("errores de rutas", () => {
  it("traduce los códigos de planificación", () => {
    expect(mensajeErrorApi("ORDEN_YA_EN_RUTA", "x")).toBe("Esa orden ya está en otra ruta.");
    expect(mensajeErrorApi("SIN_RUTA", "x")).toBe("Esa ruta no existe.");
    expect(mensajeErrorApi("ORDEN_NO_EXISTE", "x")).toBe("Esa orden no existe.");
    expect(mensajeErrorApi("PARADAS_PENDIENTES", "x")).toContain("no se puede cerrar");
    expect(mensajeErrorApi("RUTA_NO_INICIADA", "La ruta está cerrada")).toBe("La ruta está cerrada");
  });

  it("SIN_PERMISO usa el texto de la pantalla, y si no hay, el de la API", () => {
    const rutas = { sinPermiso: "No tienes permiso para planificar rutas." };
    expect(mensajeErrorApi("SIN_PERMISO", "permiso", {}, rutas)).toBe("No tienes permiso para planificar rutas.");
    expect(mensajeErrorApi("SIN_PERMISO", "Sin permiso para registrar ventas")).toBe("Sin permiso para registrar ventas");
  });
});

