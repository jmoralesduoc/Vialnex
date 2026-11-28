import { describe, expect, it } from "vitest";
import type { ResultadoCargaApi } from "../api/ventas";
import type { VentaImportada } from "./importarVenta";
import {
  accionCarga,
  aplicarResultadoCarga,
  corregirFila,
  estadoCarga,
  filasPorEnviar,
  netoRegistrado,
  ordenarCargas,
  productosDeCarga,
  tipoArchivo,
  ventasConProblemas,
  type CargaVentas,
  type EstadoFila,
  type FilaImportada,
} from "./cargasVentas";

function ventaImportada(folio: string, cambios: Partial<VentaImportada> = {}): VentaImportada {
  return {
    folio,
    rutCliente: "",
    cliente: "Cliente",
    direccion: "Calle 1",
    comuna: "Maipú",
    fechaDespacho: "2026-10-25",
    productos: [{ descripcion: "Caja", cantidad: 1, largoCm: 10, anchoCm: 10, altoCm: 10, pesoKg: 1 }],
    avisos: [],
    errores: [],
    ...cambios,
  };
}

function fila(estado: EstadoFila, lineas = 1, folio = Math.random().toString()): FilaImportada {
  const venta = ventaImportada(folio, { productos: Array.from({ length: lineas }, () => ventaImportada("x").productos[0]!) });
  return { id: folio, venta, errores: estado === "con_errores" ? ["Falta el cliente."] : [], estado };
}

describe("cargas de ventas", () => {
  it("está procesada cuando todas sus ventas se registraron", () => {
    expect(estadoCarga([fila("registrada"), fila("registrada")])).toBe("procesada");
  });

  it("queda con errores si alguna venta no se puede enviar o fue rechazada, aunque otras se hayan registrado", () => {
    expect(estadoCarga([fila("registrada"), fila("con_errores")])).toBe("con_errores");
    expect(estadoCarga([fila("registrada"), fila("rechazada")])).toBe("con_errores");
  });

  it("está pendiente si lo que queda se puede enviar sin problemas", () => {
    expect(estadoCarga([fila("lista"), fila("lista")])).toBe("pendiente");
    expect(estadoCarga([fila("registrada"), fila("lista")])).toBe("pendiente");
    expect(estadoCarga([])).toBe("pendiente");
  });

  it("cuenta las ventas con problemas y las líneas de producto", () => {
    const filas = [fila("registrada", 3), fila("con_errores", 2), fila("rechazada", 1), fila("lista", 4)];
    expect(ventasConProblemas(filas)).toBe(2);
    expect(productosDeCarga(filas)).toBe(10);
  });

  it("nunca vuelve a enviar una registrada ni una a la que le faltan datos", () => {
    const filas = [fila("registrada", 1, "A"), fila("con_errores", 1, "B"), fila("rechazada", 1, "C"), fila("lista", 1, "D")];
    expect(filasPorEnviar(filas).map((f) => f.id)).toEqual(["C", "D"]);
  });

  it("distingue Excel de CSV por la extensión", () => {
    expect(tipoArchivo("ventas.xlsx")).toBe("xls");
    expect(tipoArchivo("Pedidos.CSV")).toBe("csv");
  });

  it("cada estado tiene su botón", () => {
    expect(accionCarga("procesada")).toBe("Ver detalle");
    expect(accionCarga("con_errores")).toBe("Revisar");
    expect(accionCarga("pendiente")).toBe("Continuar");
  });

  it("ordena las cargas de la más reciente a la más antigua", () => {
    const carga = (id: string, fecha: string) => ({ id, nombreArchivo: id, fecha, filas: [], avisos: [] }) as CargaVentas;
    const orden = ordenarCargas([carga("a", "2026-10-12T09:20:00"), carga("c", "2026-10-19T16:42:00"), carga("b", "2026-10-18T11:05:00")]);
    expect(orden.map((c) => c.id)).toEqual(["c", "b", "a"]);
  });
});

describe("aplicarResultadoCarga", () => {
  const resultado: ResultadoCargaApi = {
    recibidas: 3,
    creadas: 1,
    rechazadas: 2,
    neto: 24960,
    ventas: [{ folio: "VT-03000", venta_id: 41, lineas: 5, neto: 24960 }],
    errores: [
      { folio: "VT-03018", motivo: "comuna inexistente", codigo: "COMUNA_NO_EXISTE" },
      { folio: "VT-03020", motivo: "sin precio", codigo: "SIN_TARIFA" },
    ],
  };
  const filas = [
    { ...fila("lista", 1, "VT-03000") },
    { ...fila("lista", 1, "VT-03018"), venta: ventaImportada("VT-03018", { comuna: "Maipuu" }) },
    { ...fila("rechazada", 1, "VT-03020") },
    { ...fila("registrada", 1, "VT-02999"), registro: { ventaId: 40, lineas: 1, neto: 3990 } },
  ];

  it("marca lo que entró con el neto de la API y lo rechazado con su motivo", () => {
    const enviadas = new Set(["VT-03000", "VT-03018", "VT-03020"]);
    const [creada, comuna, tarifa, anterior] = aplicarResultadoCarga(filas, enviadas, resultado, () => "RM urbana");

    expect(creada).toMatchObject({ estado: "registrada", registro: { ventaId: 41, lineas: 5, neto: 24960 } });
    expect(comuna).toMatchObject({
      estado: "rechazada",
      rechazo: { codigo: "COMUNA_NO_EXISTE", mensaje: "La comuna Maipuu no existe. Revisa cómo está escrita.", deConfiguracion: false },
    });
    expect(tarifa!.rechazo).toMatchObject({ codigo: "SIN_TARIFA", deConfiguracion: true });
    expect(anterior).toBe(filas[3]);
  });

  it("una enviada que no aparece en la respuesta queda rechazada, no registrada", () => {
    const [sinRespuesta] = aplicarResultadoCarga([fila("lista", 1, "VT-9")], new Set(["VT-9"]), { ...resultado, ventas: [], errores: [] });
    expect(sinRespuesta!.estado).toBe("rechazada");
  });

  it("suma solo los netos que devolvió la API", () => {
    const actualizadas = aplicarResultadoCarga(filas, new Set(["VT-03000"]), resultado);
    expect(netoRegistrado(actualizadas)).toBe(24960 + 3990);
  });
});

describe("corregirFila", () => {
  it("una rechazada corregida queda lista para el próximo envío y sin el motivo anterior", () => {
    const rechazada: FilaImportada = {
      ...fila("rechazada", 1, "VT-1"),
      rechazo: { codigo: "COMUNA_NO_EXISTE", motivo: "", mensaje: "", deConfiguracion: false },
    };
    const corregida = corregirFila(rechazada, ventaImportada("VT-1", { comuna: "Maipú" }));
    expect(corregida).toMatchObject({ estado: "lista", errores: [] });
    expect(corregida.rechazo).toBeUndefined();
  });

  it("si la corrección deja un campo obligatorio vacío, no se envía", () => {
    expect(corregirFila(fila("rechazada"), ventaImportada("VT-1", { direccion: "" })).estado).toBe("con_errores");
  });

  it("una registrada no se toca", () => {
    const registrada = fila("registrada");
    expect(corregirFila(registrada, ventaImportada("otro"))).toBe(registrada);
  });
});
