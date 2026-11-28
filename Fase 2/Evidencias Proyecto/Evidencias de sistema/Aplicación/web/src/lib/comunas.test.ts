import { describe, expect, it } from "vitest";
import { buscarComuna, claveComuna, comunaDesdeApi } from "./comunas";
import { COMUNAS_DE_PRUEBA, RESPUESTA_COMUNAS_DE_PRUEBA } from "./comunas.fixture";

describe("claveComuna", () => {
  it("quita tildes, mayúsculas y espacios sobrantes", () => {
    expect(["Peñalolén", "PEÑALOLEN", "Penalolen", " peñalolén "].map(claveComuna)).toEqual(Array(4).fill("penalolen"));
  });

  it("coincide con la clave que entrega la API para cada comuna", () => {
    for (const c of RESPUESTA_COMUNAS_DE_PRUEBA) expect(claveComuna(c.nombre)).toBe(c.clave);
  });
});

describe("comunaDesdeApi", () => {
  it("toma el nombre, la clave y la zona tal como vienen de la API", () => {
    expect(comunaDesdeApi(RESPUESTA_COMUNAS_DE_PRUEBA[0]!)).toEqual({ comuna: "Santiago", clave: "santiago", zonaNombre: "RM urbana" });
    expect(buscarComuna(COMUNAS_DE_PRUEBA, "puente alto")?.zonaNombre).toBe("RM periférica");
  });
});

describe("buscarComuna", () => {
  it("encuentra las seis comunas que antes se rechazaban", () => {
    for (const n of ["San Miguel", "Estación Central", "La Reina", "Cerrillos", "Peñalolén", "Independencia"]) {
      expect(buscarComuna(COMUNAS_DE_PRUEBA, n)?.comuna).toBe(n);
    }
  });

  it("no inventa comunas que la API no entregó", () => {
    expect(buscarComuna(COMUNAS_DE_PRUEBA, "Atlantis")).toBeUndefined();
    expect(buscarComuna([], "Maipú")).toBeUndefined();
  });
});
