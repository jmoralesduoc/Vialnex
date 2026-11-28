import { describe, expect, it } from "vitest";
import type { CamionOperacion, Ruta, UbicacionCamion } from "../types";
import {
  armarFilasUbicacion,
  contarPorEstado,
  estadoSenal,
  filtrarFilas,
  posicionIntermedia,
  textoUltimaSenal,
} from "./ubicacion";

describe("posicionIntermedia: deslizamiento del marcador", () => {
  const desde = { lat: -33.5, lng: -70.7 };
  const hasta = { lat: -33.4, lng: -70.5 };

  it("empieza en la posición anterior y termina en la nueva", () => {
    expect(posicionIntermedia(desde, hasta, 0)).toEqual(desde);
    expect(posicionIntermedia(desde, hasta, 1)).toEqual(hasta);
  });

  it("a mitad de camino está en el punto medio", () => {
    const medio = posicionIntermedia(desde, hasta, 0.5);
    expect(medio.lat).toBeCloseTo(-33.45);
    expect(medio.lng).toBeCloseTo(-70.6);
  });

  it("arranca y frena suave: al principio avanza menos que en línea recta y al final más", () => {
    expect(posicionIntermedia(desde, hasta, 0.1).lng).toBeLessThan(-70.7 + 0.2 * 0.1);
    expect(posicionIntermedia(desde, hasta, 0.9).lng).toBeGreaterThan(-70.7 + 0.2 * 0.9);
  });

  it("fuera de 0 a 1 se queda en los extremos", () => {
    expect(posicionIntermedia(desde, hasta, -1)).toEqual(desde);
    expect(posicionIntermedia(desde, hasta, 2)).toEqual(hasta);
  });
});

const AHORA = new Date("2026-10-27T12:00:00Z");
const haceMin = (min: number): UbicacionCamion => ({
  patente: "BBCR-45",
  rutaId: 1,
  lat: -33.5,
  lng: -70.7,
  velocidadKmh: 30,
  registradaEn: new Date(AHORA.getTime() - min * 60_000).toISOString(),
});

describe("señal del camión", () => {
  it("está en vivo hasta 5 minutos y después queda sin señal", () => {
    expect([0, 4.9, 5, 5.1, 60].map((m) => estadoSenal(haceMin(m), AHORA))).toEqual([
      "en_vivo",
      "en_vivo",
      "en_vivo",
      "sin_senal",
      "sin_senal",
    ]);
  });

  it("dice la última señal en la unidad que se lee mejor", () => {
    expect([0.4, 1, 12, 59, 60, 150].map((m) => textoUltimaSenal(haceMin(m), AHORA))).toEqual([
      "ahora",
      "hace 1 min",
      "hace 12 min",
      "hace 59 min",
      "hace 1 h",
      "hace 2 h",
    ]);
  });

  it("una hora del futuro (reloj distinto) no da tiempos negativos", () => {
    expect(textoUltimaSenal(haceMin(-3), AHORA)).toBe("ahora");
    expect(estadoSenal(haceMin(-3), AHORA)).toBe("en_vivo");
  });
});

describe("lista de ubicación", () => {
  const camion = (patente: string, estado: CamionOperacion["estado"]): CamionOperacion =>
    ({ patente, ruta: `Ruta ${patente}`, zona: "rm_urbana", bultosEntregados: 3, bultosTotales: 10, estado, observaciones: [] }) as CamionOperacion;
  const ubic = (patente: string, min: number): UbicacionCamion => ({ ...haceMin(min), patente });
  const ruta = (patente: string, estado: Ruta["estado"], conductor: string | null): Ruta =>
    ({
      id: 7,
      codigo: "RT-1",
      estado,
      fecha: "2026-10-27",
      vehiculo: { id: 1, patente },
      conductor: conductor ? { id: "9", nombre: conductor } : null,
      paradas: 4,
      resueltas: 1,
    }) as Ruta;

  const operacion = [camion("AAAA-11", "en_ruta"), camion("BBBB-22", "en_ruta"), camion("CCCC-33", "en_bodega"), camion("DDDD-44", "entregado")];
  const filas = armarFilasUbicacion(
    operacion,
    [ubic("AAAA-11", 1), ubic("DDDD-44", 1), ubic("ZZZZ-99", 30)],
    [ruta("AAAA-11", "en_ruta", "Juan Pérez")],
    AHORA,
  );

  it("clasifica por estado y ordena: en ruta, sin señal, entregado, en bodega", () => {
    expect(filas.map((f) => [f.patente, f.estado])).toEqual([
      ["AAAA-11", "en_ruta"],
      ["BBBB-22", "sin_senal"], // salió y nunca mandó una posición
      ["ZZZZ-99", "sin_senal"], // última posición de hace 30 min
      ["DDDD-44", "entregado"],
      ["CCCC-33", "en_bodega"],
    ]);
  });

  it("un camión que solo se conoce por su posición entra a la lista, sin avance", () => {
    const extra = filas.find((f) => f.patente === "ZZZZ-99");
    expect(extra).toMatchObject({ rutaNombre: null, entregados: null, total: null });
  });

  it("toma el conductor de la ruta de la API", () => {
    expect(filas[0]?.ruta?.conductor?.nombre).toBe("Juan Pérez");
    expect(filas[1]?.ruta).toBeNull();
  });

  it("cuenta por estado", () => {
    expect(contarPorEstado(filas)).toEqual({ en_ruta: 1, sin_senal: 2, entregado: 1, en_bodega: 1 });
  });

  it("filtra por estado y por texto sin distinguir tildes ni mayúsculas", () => {
    expect(filtrarFilas(filas, "sin_senal", "").map((f) => f.patente)).toEqual(["BBBB-22", "ZZZZ-99"]);
    expect(filtrarFilas(filas, "todos", "perez").map((f) => f.patente)).toEqual(["AAAA-11"]);
    expect(filtrarFilas(filas, "todos", " ruta cccc").map((f) => f.patente)).toEqual(["CCCC-33"]);
    expect(filtrarFilas(filas, "en_ruta", "bbbb")).toEqual([]);
  });
});
