import { describe, expect, it } from "vitest";
import { OPERACION_DE_PRUEBA } from "./monitoreo.fixture";
import { PROVEEDORES_INICIALES } from "../data/proveedores";
import { CAMIONES_DE_PRUEBA, documentosDePrueba, INDISPONIBILIDADES_DE_PRUEBA, RUTAS_DE_PRUEBA } from "./flota.fixture";
import { armarFicha, filtrarCamiones, type DatosFicha } from "./zoom";

const hoy = new Date(2026, 9, 18); // 18-10-2026
const datos: DatosFicha = {
  rutas: RUTAS_DE_PRUEBA,
  operacion: OPERACION_DE_PRUEBA,
  indisponibilidades: INDISPONIBILIDADES_DE_PRUEBA,
  proveedores: PROVEEDORES_INICIALES,
};
const camion = (patente: string) => CAMIONES_DE_PRUEBA.find((c) => c.patente === patente)!;

describe("zoom de camiones", () => {
  it("reúne los datos de un camión en ruta", () => {
    const ficha = armarFicha(camion("BBCR-45"), datos, hoy);
    expect(ficha.estado).toBe("en_ruta");
    expect(ficha.proveedor?.nombre).toBe("Transportes Andes Ltda.");
    // El conductor sale de la ruta: la API liga conductor y camión en cada ruta.
    expect(ficha.conductor?.nombre).toBe("Luis Fuentes");
    expect(ficha.rutaActual?.codigo).toBe("RT-20261018-1");
    expect(ficha.operacion?.bultosTotales).toBeGreaterThan(0);
    expect(ficha.documentos.map((d) => d.estado)).toEqual(["vigente", "vigente", "vigente"]);
    expect(ficha.indisponibilidades.map((i) => i.id)).toEqual(["ind-02"]);
  });

  it("usa la ruta planificada cuando el camión todavía no sale", () => {
    const ficha = armarFicha(camion("FVWX-77"), datos, hoy);
    expect(ficha.estado).toBe("en_bodega");
    expect(ficha.rutaActual?.estado).toBe("planificada");
  });

  it("separa las rutas ya cerradas de la actual", () => {
    const ficha = armarFicha(camion("CFHK-12"), datos, hoy);
    expect(ficha.estado).toBe("no_disponible");
    expect(ficha.rutaActual).toBeNull();
    expect(ficha.rutasCerradas.map((r) => r.codigo)).toEqual(["RT-20261018-6"]);
    expect(ficha.indisponibilidades[0]?.estado).toBe("vigente");
  });

  it("marca el estado de cada documento", () => {
    const ficha = armarFicha(camion("HNQP-63"), datos, hoy);
    expect(ficha.documentos.map((d) => `${d.tipo}:${d.estado}`)).toEqual([
      "revision_tecnica:vigente",
      "permiso_circulacion:vigente",
      "seguro:vencido",
    ]);
  });

  it("marca sin dato un documento que no está cargado", () => {
    const ficha = armarFicha({ ...camion("HNQP-63"), documentos: documentosDePrueba({ seguro: "2026-09-30" }) }, datos, hoy);
    expect(ficha.documentos.map((d) => `${d.tipo}:${d.estado}`)).toEqual([
      "revision_tecnica:null",
      "permiso_circulacion:null",
      "seguro:vencido",
    ]);
  });

  it("un camión sin ruta, sin conductor y sin historial queda con la ficha vacía", () => {
    const ficha = armarFicha(camion("JLMN-31"), datos, hoy);
    expect(ficha.rutaActual).toBeNull();
    expect(ficha.conductor).toBeNull();
    expect(ficha.operacion).toBeUndefined();
    expect(ficha.indisponibilidades).toEqual([]);
  });

  it("filtra por patente, por proveedor y por estado", () => {
    const patentes = (texto: string, estado: "" | "en_ruta" | "no_disponible" = "") =>
      filtrarCamiones(CAMIONES_DE_PRUEBA, PROVEEDORES_INICIALES, RUTAS_DE_PRUEBA, { texto, estado }).map((c) => c.patente);

    expect(patentes("bbcr")).toEqual(["BBCR-45"]);
    expect(patentes("  bbcr - 45 ".replace("- ", "-"))).toEqual(["BBCR-45"]);
    expect(patentes("cordillera")).toEqual(["HNQP-63", "CFHK-12", "JLMN-31"]);
    expect(patentes("", "en_ruta")).toEqual(["BBCR-45", "DKRT-88", "GHLM-09"]);
    expect(patentes("cordillera", "no_disponible")).toEqual(["CFHK-12"]);
    expect(patentes("zzz")).toEqual([]);
    expect(patentes("")).toHaveLength(CAMIONES_DE_PRUEBA.length);
  });
});
