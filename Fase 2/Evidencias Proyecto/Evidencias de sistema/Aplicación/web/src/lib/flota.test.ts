import { describe, expect, it } from "vitest";
import { CAMIONES_DE_PRUEBA, documentosDePrueba, RUTAS_DE_PRUEBA } from "./flota.fixture";
import {
  camionesDisponibles,
  contarPorEstado,
  diasParaVencimiento,
  documentosPendientes,
  estadoOperativo,
  estadoVencimiento,
  marcaDocumentos,
  normalizarPatente,
  peorEstadoDocumentos,
  textoVencimiento,
} from "./flota";

const hoy = new Date(2026, 9, 18); // 18-10-2026
const porPatente = (p: string) => CAMIONES_DE_PRUEBA.find((c) => c.patente === p)!;

describe("flota", () => {
  it("cuenta los días hasta el vencimiento", () => {
    expect(diasParaVencimiento("2026-10-18", hoy)).toBe(0);
    expect(diasParaVencimiento("2026-10-28", hoy)).toBe(10);
    expect(diasParaVencimiento("2026-10-02", hoy)).toBe(-16);
  });

  it("clasifica un documento como vigente, por vencer o vencido", () => {
    expect(estadoVencimiento("2026-10-17", hoy)).toBe("vencido");
    expect(estadoVencimiento("2026-10-18", hoy)).toBe("por_vencer");
    expect(estadoVencimiento("2026-11-17", hoy)).toBe("por_vencer");
    expect(estadoVencimiento("2026-11-18", hoy)).toBe("vigente");
  });

  it("escribe el plazo en palabras", () => {
    expect(textoVencimiento("2026-10-28", hoy)).toBe("Vence en 10 días");
    expect(textoVencimiento("2026-10-19", hoy)).toBe("Vence en 1 día");
    expect(textoVencimiento("2026-10-18", hoy)).toBe("Vence hoy");
    expect(textoVencimiento("2026-10-02", hoy)).toBe("Venció hace 16 días");
  });

  it("normaliza la patente", () => {
    expect(normalizarPatente("  bbcr -45 ")).toBe("BBCR-45");
  });

  it("cuenta camiones por estado", () => {
    expect(contarPorEstado(CAMIONES_DE_PRUEBA, RUTAS_DE_PRUEBA)).toEqual({ en_ruta: 3, en_bodega: 3, no_disponible: 1 });
  });

  it("lista los documentos vencidos o por vencer de toda la flota", () => {
    const lista = documentosPendientes(CAMIONES_DE_PRUEBA, hoy).map((d) => `${d.camion.patente} ${d.tipo} ${d.estado}`);
    expect(lista).toEqual([
      "DKRT-88 revision_tecnica por_vencer",
      "GHLM-09 permiso_circulacion por_vencer",
      "FVWX-77 revision_tecnica vencido",
      "HNQP-63 seguro vencido",
      "JLMN-31 revision_tecnica por_vencer",
    ]);
  });

  it("resume los documentos de un camión con su peor estado", () => {
    expect(peorEstadoDocumentos(porPatente("HNQP-63"), hoy)).toBe("vencido");
    expect(peorEstadoDocumentos(porPatente("GHLM-09"), hoy)).toBe("por_vencer");
    expect(peorEstadoDocumentos(porPatente("BBCR-45"), hoy)).toBe("vigente");
  });

  it("marca en las listas los camiones con documentos pendientes", () => {
    expect(marcaDocumentos(porPatente("HNQP-63"), hoy)).toBe(" · ⚠ 1 documento vencido");
    expect(marcaDocumentos(porPatente("FVWX-77"), hoy)).toBe(" · ⚠ 1 documento vencido");
    expect(marcaDocumentos(porPatente("GHLM-09"), hoy)).toBe(" · ⚠ 1 por vencer");
    expect(marcaDocumentos(porPatente("BBCR-45"), hoy)).toBe("");
    const dosVencidos = { ...porPatente("BBCR-45"), documentos: documentosDePrueba({ revision_tecnica: "2026-01-01", permiso_circulacion: "2026-01-01", seguro: "2027-03-31" }) };
    expect(marcaDocumentos(dosVencidos, hoy)).toBe(" · ⚠ 2 documentos vencidos");
  });

  it("deduce el estado del camión desde sus rutas", () => {
    expect(estadoOperativo(porPatente("BBCR-45"), RUTAS_DE_PRUEBA)).toBe("en_ruta");
    expect(estadoOperativo(porPatente("FVWX-77"), RUTAS_DE_PRUEBA)).toBe("en_bodega"); // ruta solo planificada
    expect(estadoOperativo(porPatente("CFHK-12"), RUTAS_DE_PRUEBA)).toBe("no_disponible");
  });

  it("un camión que la API no tiene operativo no está disponible", () => {
    expect(estadoOperativo({ ...porPatente("JLMN-31"), estadoApi: "mantenimiento" }, RUTAS_DE_PRUEBA)).toBe("no_disponible");
  });

  it("un documento sin fecha no cuenta como pendiente ni como vigente", () => {
    const sinDatos = { ...porPatente("BBCR-45"), documentos: documentosDePrueba({}) };
    expect(documentosPendientes([sinDatos], hoy)).toEqual([]);
    expect(peorEstadoDocumentos({ ...porPatente("HNQP-63"), documentos: documentosDePrueba({ seguro: "2026-09-30" }) }, hoy)).toBe("vencido");
  });

  it("ofrece para una ruta nueva solo camiones libres y disponibles", () => {
    // BBCR/DKRT/GHLM en ruta, FVWX/HNQP con ruta planificada, CFHK no disponible: queda JLMN.
    expect(camionesDisponibles(CAMIONES_DE_PRUEBA, RUTAS_DE_PRUEBA).map((c) => c.patente)).toEqual(["JLMN-31"]);
  });
});
