import { describe, expect, it } from "vitest";
import type { PosicionOrden } from "../types";
import { accionReposicion, codigoReposicion, errorReposicion, posicionesExcluidas, puedeReponer } from "./reposicion";

const posicion = (id: number, estado: PosicionOrden["estado"], descripcion = `Producto ${id}`): PosicionOrden => ({
  id,
  guiaNumero: "G-1",
  codigoBarras: `CB${id}`,
  cantidadBultos: 1,
  estado,
  descripcion,
  marcadaEn: null,
  marcadaPor: null,
  observaciones: null,
  fotoUrl: null,
});

const parcial = {
  estado: "carga_parcial",
  ordenOrigenCodigo: null,
  reposicion: null,
  posiciones: [posicion(1, "cargada"), posicion(2, "sin_stock"), posicion(3, "danada")],
};
const DESPACHO = ["despachador"];

describe("accionReposicion", () => {
  it("ofrece el botón en una carga parcial con excluidas, a despacho y administración", () => {
    expect(accionReposicion(parcial, DESPACHO)).toBe("boton");
    expect(accionReposicion(parcial, ["Administrador"])).toBe("boton");
  });

  it("también en una orden ya en ruta o cerrada que tuvo excluidas", () => {
    expect(accionReposicion({ ...parcial, estado: "en_ruta" }, DESPACHO)).toBe("boton");
    expect(accionReposicion({ ...parcial, estado: "cerrada" }, DESPACHO)).toBe("boton");
  });

  it("no lo ofrece con carga completa", () => {
    const completa = { ...parcial, estado: "carga_confirmada", posiciones: [posicion(1, "cargada")] };
    expect(accionReposicion(completa, DESPACHO)).toBe("nada");
  });

  it("no lo ofrece en una orden que ya es reposición", () => {
    expect(accionReposicion({ ...parcial, ordenOrigenCodigo: "OT-2" }, DESPACHO)).toBe("nada");
  });

  it("no lo ofrece mientras la carga sigue en bodega ni en una orden cancelada", () => {
    expect(accionReposicion({ ...parcial, estado: "en_bodega" }, DESPACHO)).toBe("nada");
    expect(accionReposicion({ ...parcial, estado: "cancelada" }, DESPACHO)).toBe("nada");
  });

  it("no lo ofrece a bodega ni a otros roles", () => {
    expect(accionReposicion(parcial, ["bodega"])).toBe("nada");
    expect(accionReposicion(parcial, ["transporte", "ventas"])).toBe("nada");
    expect(accionReposicion(parcial, [])).toBe("nada");
  });

  it("con la reposición ya generada muestra el enlace, para cualquier rol", () => {
    const hecha = { ...parcial, reposicion: { id: 118, codigo: "OT-2-R" } };
    expect(accionReposicion(hecha, DESPACHO)).toBe("enlace");
    expect(accionReposicion(hecha, ["bodega"])).toBe("enlace");
  });
});

describe("apoyo de la confirmación", () => {
  it("lista solo las sin stock y dañadas", () => {
    expect(posicionesExcluidas(parcial.posiciones).map((p) => p.id)).toEqual([2, 3]);
  });

  it("nombra el código como la API: -R, cortado a 30", () => {
    expect(codigoReposicion("OT-47")).toBe("OT-47-R");
    expect(codigoReposicion("X".repeat(29))).toBe(`${"X".repeat(29)}-`);
    expect(codigoReposicion("X".repeat(29))).toHaveLength(30);
  });

  it("reconoce los roles sin importar mayúsculas ni espacios", () => {
    expect(puedeReponer([" Despachador "])).toBe(true);
    expect(puedeReponer(["bodeguero"])).toBe(false);
  });
});

describe("errorReposicion", () => {
  const errorApi = (codigo: string | null, mensaje = "texto de la API") =>
    Object.assign(new Error(mensaje), { estado: 409, codigo, cuerpo: {} });

  it("ramifica por código, no por el texto", () => {
    expect(errorReposicion(errorApi("YA_TIENE_REPOSICION", "otra redacción"))).toEqual({
      mensaje: "Esta orden ya generó su reposición.",
      accion: "recargar",
    });
    expect(errorReposicion(errorApi("NO_ES_CARGA_PARCIAL")).mensaje).toBe(
      "Solo una carga que quedó incompleta genera reposición.",
    );
    expect(errorReposicion(errorApi("CARGA_INCONSISTENTE")).mensaje).toBe(
      "La carga original todavía tiene posiciones sin marcar.",
    );
    expect(errorReposicion(errorApi("SIN_PERMISO")).mensaje).toBe(
      "Tu cuenta no puede generar reposiciones: lo hace despacho.",
    );
    expect(errorReposicion(errorApi("CODIGO_REPOSICION_EN_USO")).mensaje).toBe(
      "Ya existe una orden con ese código. Avisar a despacho.",
    );
  });

  it("ORDEN_NO_EXISTE vuelve a la lista", () => {
    expect(errorReposicion(errorApi("ORDEN_NO_EXISTE"))).toEqual({ mensaje: "Esa orden ya no existe.", accion: "volver" });
  });

  it("un código desconocido o un fallo de red muestran el texto, sin acción", () => {
    expect(errorReposicion(errorApi("OTRO", "Algo raro"))).toEqual({ mensaje: "Algo raro", accion: null });
    expect(errorReposicion(new Error("Failed to fetch"))).toEqual({ mensaje: "Failed to fetch", accion: null });
    expect(errorReposicion("x").accion).toBeNull();
  });
});
