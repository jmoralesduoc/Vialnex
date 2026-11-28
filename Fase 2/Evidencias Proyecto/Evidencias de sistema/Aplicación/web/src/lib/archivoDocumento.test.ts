import { describe, expect, it } from "vitest";
import { MAX_BYTES_ARCHIVO_DOCUMENTO, errorArchivoDocumento } from "./archivoDocumento";

describe("errorArchivoDocumento", () => {
  it("acepta PDF e imágenes de hasta 8 MB", () => {
    expect(errorArchivoDocumento({ type: "application/pdf", size: 1000 })).toBeNull();
    expect(errorArchivoDocumento({ type: "image/jpeg", size: MAX_BYTES_ARCHIVO_DOCUMENTO })).toBeNull();
    expect(errorArchivoDocumento({ type: "image/png", size: 500 })).toBeNull();
  });

  it("rechaza otros tipos", () => {
    expect(errorArchivoDocumento({ type: "application/msword", size: 1000 })).toMatch(/PDF o una imagen/);
    expect(errorArchivoDocumento({ type: "", size: 1000 })).toMatch(/PDF o una imagen/);
  });

  it("rechaza lo que pasa de 8 MB o viene vacío", () => {
    expect(errorArchivoDocumento({ type: "application/pdf", size: MAX_BYTES_ARCHIVO_DOCUMENTO + 1 })).toMatch(/8 MB/);
    expect(errorArchivoDocumento({ type: "application/pdf", size: 0 })).toMatch(/vacío/);
  });
});
