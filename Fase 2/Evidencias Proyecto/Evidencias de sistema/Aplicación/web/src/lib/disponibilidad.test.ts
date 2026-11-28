import { describe, expect, it } from "vitest";
import { CAMIONES_DE_PRUEBA, INDISPONIBILIDADES_DE_PRUEBA, RUTAS_DE_PRUEBA } from "./flota.fixture";
import {
  errorReporte,
  fechaIso,
  motivoNoReportar,
  ordenarIndisponibilidades,
  resumenDisponibilidad,
} from "./disponibilidad";

const hoy = new Date(2026, 9, 18); // 18-10-2026
const camion = (patente: string) => CAMIONES_DE_PRUEBA.find((c) => c.patente === patente);

describe("disponibilidad", () => {
  it("da la fecha local como AAAA-MM-DD", () => {
    expect(fechaIso(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(fechaIso(hoy)).toBe("2026-10-18");
  });

  it("no deja reportar un camión que está en ruta ni uno que ya figura no disponible", () => {
    expect(motivoNoReportar(camion("BBCR-45"), RUTAS_DE_PRUEBA, INDISPONIBILIDADES_DE_PRUEBA)).toContain("en ruta");
    expect(motivoNoReportar(camion("CFHK-12"), RUTAS_DE_PRUEBA, INDISPONIBILIDADES_DE_PRUEBA)).toContain("ya figura");
    expect(motivoNoReportar(camion("JLMN-31"), RUTAS_DE_PRUEBA, INDISPONIBILIDADES_DE_PRUEBA)).toBeNull();
    expect(motivoNoReportar(undefined, RUTAS_DE_PRUEBA, INDISPONIBILIDADES_DE_PRUEBA)).toContain("camión");
  });

  it("valida los datos del reporte", () => {
    const base = { camionId: "cam-07", motivo: "falla_mecanica" as const, detalle: "", desde: "2026-10-18", regresoEstimado: null };
    expect(errorReporte(base)).toBeNull();
    expect(errorReporte({ ...base, desde: "" })).toContain("desde cuándo");
    expect(errorReporte({ ...base, motivo: "otro" })).toContain("detalle");
    expect(errorReporte({ ...base, regresoEstimado: "2026-10-10" })).toContain("anterior");
    expect(errorReporte({ ...base, regresoEstimado: "2026-10-18" })).toBeNull();
  });

  it("resume la disponibilidad y los documentos de la flota", () => {
    expect(resumenDisponibilidad(CAMIONES_DE_PRUEBA, RUTAS_DE_PRUEBA, hoy)).toEqual({
      noDisponibles: 1,
      disponibles: 1,
      documentosVencidos: 2,
      documentosPorVencer: 3,
    });
  });

  it("ordena: vigentes primero y luego las resueltas más recientes", () => {
    expect(ordenarIndisponibilidades(INDISPONIBILIDADES_DE_PRUEBA).map((i) => i.id)).toEqual(["ind-01", "ind-02"]);
    const extra = { ...INDISPONIBILIDADES_DE_PRUEBA[1]!, id: "ind-03", hasta: "2026-09-01" };
    expect(ordenarIndisponibilidades([extra, ...INDISPONIBILIDADES_DE_PRUEBA]).map((i) => i.id)).toEqual([
      "ind-01",
      "ind-02",
      "ind-03",
    ]);
  });
});
