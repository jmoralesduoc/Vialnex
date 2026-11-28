import { describe, expect, it } from "vitest";
import type { Aviso } from "./avisosNegocio";
import { clasificarAvisos, estadoDe, marcar, olvidarAntiguas, restaurar } from "./avisosEstado";

function aviso(id: string, extra: Partial<Aviso> = {}): Aviso {
  return {
    id,
    area: "bodega",
    nivel: "aviso",
    etiqueta: "Pendiente",
    titulo: "2 órdenes sin ruta asignada",
    detalle: "La más antigua lleva 3 horas.",
    accion: "Asignar ruta →",
    destino: { ruta: "/rutas" },
    modulo: "rutas",
    ...extra,
  };
}

describe("marcas de avisos", () => {
  it("un aviso sin marca no está ni visto ni descartado", () => {
    expect(estadoDe({}, aviso("a"))).toBeNull();
  });

  it("recuerda lo visto y lo descartado", () => {
    let marcas = marcar({}, aviso("a"), "visto");
    marcas = marcar(marcas, aviso("b"), "descartado");
    expect(estadoDe(marcas, aviso("a"))).toBe("visto");
    expect(estadoDe(marcas, aviso("b"))).toBe("descartado");
  });

  it("descartar un aviso ya visto lo descarta, pero tocar uno descartado no lo hace volver a visto", () => {
    let marcas = marcar({}, aviso("a"), "visto");
    marcas = marcar(marcas, aviso("a"), "descartado");
    expect(estadoDe(marcas, aviso("a"))).toBe("descartado");
    expect(marcar(marcas, aviso("a"), "visto")).toBe(marcas);
  });

  it("el paso del tiempo no lo reabre: el detalle cambia a cada hora y no cuenta", () => {
    const marcas = marcar({}, aviso("a"), "descartado");
    expect(estadoDe(marcas, aviso("a", { detalle: "La más antigua lleva 9 horas." }))).toBe("descartado");
  });

  it("vuelve a salir si el aviso se agrava o cambia la cantidad", () => {
    const marcas = marcar({}, aviso("a"), "descartado");
    expect(estadoDe(marcas, aviso("a", { nivel: "critico" }))).toBeNull();
    expect(estadoDe(marcas, aviso("a", { titulo: "3 órdenes sin ruta asignada" }))).toBeNull();
  });

  it("restaurar devuelve los avisos a la lista", () => {
    const marcas = marcar(marcar({}, aviso("a"), "descartado"), aviso("b"), "descartado");
    const siguiente = restaurar(marcas, [aviso("a")]);
    expect(estadoDe(siguiente, aviso("a"))).toBeNull();
    expect(estadoDe(siguiente, aviso("b"))).toBe("descartado");
  });

  it("olvida las marcas de más de 30 días", () => {
    const ahora = Date.parse("2026-10-27T12:00:00Z");
    const dia = 24 * 3_600_000;
    const marcas = { ...marcar({}, aviso("vieja"), "visto", ahora - 31 * dia), ...marcar({}, aviso("nueva"), "visto", ahora - 29 * dia) };
    expect(Object.keys(olvidarAntiguas(marcas, ahora))).toEqual(["nueva"]);
  });
});

describe("clasificarAvisos", () => {
  it("separa los descartados y marca los vistos sin quitarlos de la lista", () => {
    const marcas = marcar(marcar({}, aviso("a"), "visto"), aviso("b"), "descartado");
    const { visibles, descartados } = clasificarAvisos([aviso("a"), aviso("b"), aviso("c")], marcas);
    expect(visibles.map((v) => [v.aviso.id, v.visto])).toEqual([
      ["a", true],
      ["c", false],
    ]);
    expect(descartados.map((a) => a.id)).toEqual(["b"]);
  });
});
