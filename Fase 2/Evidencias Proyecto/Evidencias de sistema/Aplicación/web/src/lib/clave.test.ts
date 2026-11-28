import { describe, expect, it } from "vitest";
import { codigoValido, errorDeClave } from "./clave";

describe("clave", () => {
  it("acepta contraseñas con letra y número de 8 a 72 caracteres", () => {
    expect(errorDeClave("abcdefg1")).toBeNull();
    expect(errorDeClave("a1".repeat(36))).toBeNull();
  });

  it("rechaza largo fuera de rango", () => {
    expect(errorDeClave("abc123")).not.toBeNull();
    expect(errorDeClave("a1".repeat(37))).not.toBeNull();
  });

  it("exige al menos una letra y un número", () => {
    expect(errorDeClave("abcdefgh")).not.toBeNull();
    expect(errorDeClave("12345678")).not.toBeNull();
  });

  it("el código son exactamente 6 dígitos", () => {
    expect(codigoValido("611827")).toBe(true);
    expect(codigoValido("61182")).toBe(false);
    expect(codigoValido("6118277")).toBe(false);
    expect(codigoValido("61182a")).toBe(false);
  });
});
