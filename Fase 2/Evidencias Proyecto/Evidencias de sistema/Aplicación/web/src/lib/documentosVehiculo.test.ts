import { describe, expect, it } from "vitest";
import type { DocumentoHistorialApi } from "../api/documentacionVehicular";
import { documentosDelCamion, faltaEnDocumento, puedeEditarDocumentos } from "./documentosVehiculo";

const tipos = [
  { codigo: "revision_tecnica", nombre: "Revisión técnica", obligatorio: true, diasAlerta: 30 },
  { codigo: "soap", nombre: "SOAP", obligatorio: true, diasAlerta: 15 },
];

const fila = (parcial: Partial<DocumentoHistorialApi>): DocumentoHistorialApi => ({
  id: 1,
  tipo: "soap",
  nombre: "SOAP",
  vigenteDesde: "2026-01-01",
  venceEn: "2026-12-31",
  archivoUrl: "/api/v2/archivos/2026-01/a.pdf",
  numeroDocumento: null,
  entidadEmisora: null,
  anulado: false,
  registradoEn: null,
  ...parcial,
});

describe("documentosDelCamion", () => {
  it("toma el último sin anular de cada tipo y deja sin dato los que faltan", () => {
    const historial = [
      fila({ id: 9, venceEn: "2027-12-31", anulado: true }),
      fila({ id: 8, venceEn: "2027-09-30", archivoUrl: "/api/v2/archivos/2026-10/b.pdf" }),
      fila({ id: 2, venceEn: "2026-09-30" }),
    ];
    const docs = documentosDelCamion(tipos, historial);
    expect(docs.map((d) => [d.tipo, d.nombre, d.id, d.fecha])).toEqual([
      ["revision_tecnica", "Revisión técnica", null, null],
      ["soap", "SOAP", 8, "2027-09-30"],
    ]);
    expect(docs[1]?.archivoUrl).toBe("/api/v2/archivos/2026-10/b.pdf");
    expect(docs[1]?.diasAlerta).toBe(15);
  });
});

describe("puedeEditarDocumentos", () => {
  it("administración y jefatura de flota escriben; despacho solo lee", () => {
    expect(puedeEditarDocumentos(["administrador"])).toBe(true);
    expect(puedeEditarDocumentos(["jefe_flota"])).toBe(true);
    expect(puedeEditarDocumentos(["Administrador/Web"])).toBe(true);
    expect(puedeEditarDocumentos(["despachador"])).toBe(false);
  });
});

describe("faltaEnDocumento", () => {
  const completo = { tipo: "soap", vigenteDesde: "2026-10-01", venceEn: "2027-09-30", archivo: new File(["x"], "a.pdf") };
  it("el archivo es obligatorio", () => {
    expect(faltaEnDocumento(completo)).toBeNull();
    expect(faltaEnDocumento({ ...completo, archivo: null })).toMatch(/Adjunta/);
    expect(faltaEnDocumento({ ...completo, venceEn: "" })).toMatch(/vencimiento/);
  });
});
