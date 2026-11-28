import { describe, expect, it } from "vitest";
import { agregar, mover } from "./recorrido";

describe("recorrido", () => {
  it("sube y baja una orden sin tocar las demás", () => {
    expect(mover([12, 13, 14], 2, -1)).toEqual([12, 14, 13]);
    expect(mover([12, 13, 14], 0, 1)).toEqual([13, 12, 14]);
  });

  it("no se sale de la lista", () => {
    const lista = [12, 13];
    expect(mover(lista, 0, -1)).toBe(lista);
    expect(mover(lista, 1, 1)).toBe(lista);
  });

  it("agrega al final y no repite", () => {
    const igual = (a: number, b: number) => a === b;
    expect(agregar([12], 13, igual)).toEqual([12, 13]);
    expect(agregar([12, 13], 12, igual)).toEqual([12, 13]);
  });
});
