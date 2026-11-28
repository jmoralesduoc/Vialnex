import { describe, expect, it } from "vitest";
import type { Camion } from "../types";
import { detalleAvisoDocumento, gravedadAviso, gravedadMaxima, ordenarAvisos } from "./avisosDocumentos";
import type { DocumentoPendiente } from "./flota";

const HOY = new Date(2026, 9, 20); // 20-10-2026

function aviso(patente: string, fecha: string): DocumentoPendiente {
  return { camion: { id: patente, patente } as Camion, tipo: "revision_tecnica", nombre: "Revisión técnica", fecha, estado: "por_vencer" };
}

describe("gravedadAviso", () => {
  it("vencido si la fecha ya pasó", () => {
    expect(gravedadAviso(aviso("A", "2026-10-19"), HOY)).toBe("vencido");
  });

  it("urgente hasta 7 días, incluido hoy", () => {
    expect(gravedadAviso(aviso("A", "2026-10-20"), HOY)).toBe("urgente");
    expect(gravedadAviso(aviso("A", "2026-10-27"), HOY)).toBe("urgente");
  });

  it("próximo desde el día 8", () => {
    expect(gravedadAviso(aviso("A", "2026-10-28"), HOY)).toBe("proximo");
  });
});

describe("ordenarAvisos", () => {
  it("pone primero los más graves y, dentro de cada nivel, el que vence antes", () => {
    const orden = ordenarAvisos(
      [aviso("PROX", "2026-11-05"), aviso("URG", "2026-10-25"), aviso("VENC-VIEJO", "2026-09-30"), aviso("VENC", "2026-10-02"), aviso("URG-HOY", "2026-10-20")],
      HOY,
    );
    expect(orden.map((d) => d.camion.patente)).toEqual(["VENC-VIEJO", "VENC", "URG-HOY", "URG", "PROX"]);
  });
});

describe("gravedadMaxima", () => {
  it("es el nivel más grave presente", () => {
    expect(gravedadMaxima([aviso("A", "2026-11-05"), aviso("B", "2026-10-25")], HOY)).toBe("urgente");
    expect(gravedadMaxima([aviso("A", "2026-11-05"), aviso("B", "2026-10-01")], HOY)).toBe("vencido");
    expect(gravedadMaxima([aviso("A", "2026-11-05")], HOY)).toBe("proximo");
  });

  it("es null sin avisos", () => {
    expect(gravedadMaxima([], HOY)).toBeNull();
  });
});

describe("detalleAvisoDocumento", () => {
  it("dice el documento, cuándo vence y la fecha", () => {
    expect(detalleAvisoDocumento(aviso("A", "2026-11-05"), HOY)).toBe("Revisión técnica: vence en 16 días (05-11-2026)");
  });
});
