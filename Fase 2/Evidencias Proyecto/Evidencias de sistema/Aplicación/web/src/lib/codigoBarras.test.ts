import { describe, expect, it } from "vitest";
import { esEan13, modulosEan13, svgEan13 } from "./codigoBarras";

describe("EAN-13", () => {
  it("valida el dígito verificador, igual que el generador de la API", () => {
    expect(esEan13("7800000410001")).toBe(false);
    expect(esEan13("4006381333931")).toBe(true);
    expect(esEan13("123")).toBe(false);
    expect(esEan13("ABC0000000000")).toBe(false);
  });

  it("arma los 95 módulos con guardas al inicio, al medio y al final", () => {
    const modulos = modulosEan13("4006381333931")!;
    expect(modulos).toHaveLength(95);
    expect(modulos.slice(0, 3)).toBe("101");
    expect(modulos.slice(45, 50)).toBe("01010");
    expect(modulos.slice(92)).toBe("101");
    // Primer dígito 4 → paridad LGLLGG; el segundo dígito (0) va con la tabla L.
    expect(modulos.slice(3, 10)).toBe("0001101");
  });

  it("no dibuja un código que no es EAN-13", () => {
    expect(svgEan13("VT-03000-1")).toBeNull();
    expect(svgEan13("4006381333931")).toContain('aria-label="4006381333931"');
  });
});
