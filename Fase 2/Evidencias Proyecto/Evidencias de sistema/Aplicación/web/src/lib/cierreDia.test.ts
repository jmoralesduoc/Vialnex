import { describe, expect, it } from "vitest";
import { resumenCierreRuta, rutasDelDia } from "./cierreDia";
import type { DetalleRuta, ParadaRuta } from "../types";

function parada(id: number, resultado: "entregada" | "fallida" | null): ParadaRuta {
  return {
    id,
    secuencia: id,
    resuelta: resultado !== null,
    entregada: resultado === "entregada",
    guia: null,
    orden: { id, codigo: `OT-${id}` },
    destinatario: null,
    direccion: null,
    comuna: null,
    telefono: null,
    ventanaDesde: null,
    ventanaHasta: null,
    entrega: null,
  };
}

function ruta(id: number, patente: string, estado: DetalleRuta["estado"], fecha: string, paradas: ParadaRuta[]): DetalleRuta {
  return {
    id,
    codigo: `RT-${id}`,
    estado,
    fecha,
    vehiculo: { id, patente },
    conductor: null,
    salidaEn: null,
    cierreEn: null,
    paradas,
  };
}

describe("resumenCierreRuta", () => {
  it("cuenta entregadas, no entregadas y pendientes", () => {
    const r = ruta(1, "AAAA-11", "en_ruta", "2026-11-18", [parada(1, "entregada"), parada(2, "fallida"), parada(3, null)]);
    expect(resumenCierreRuta(r)).toEqual({ total: 3, entregadas: 1, noEntregadas: 1, pendientes: 1, porCerrar: false });
  });

  it("está por cerrar cuando está en ruta y todas las paradas tienen resultado", () => {
    const r = ruta(1, "AAAA-11", "en_ruta", "2026-11-18", [parada(1, "entregada"), parada(2, "fallida")]);
    expect(resumenCierreRuta(r).porCerrar).toBe(true);
  });

  it("una ruta cerrada o planificada, o sin paradas, no está por cerrar", () => {
    expect(resumenCierreRuta(ruta(1, "A", "cerrada", "2026-11-18", [parada(1, "entregada")])).porCerrar).toBe(false);
    expect(resumenCierreRuta(ruta(2, "A", "planificada", "2026-11-18", [parada(1, "entregada")])).porCerrar).toBe(false);
    expect(resumenCierreRuta(ruta(3, "A", "en_ruta", "2026-11-18", [])).porCerrar).toBe(false);
  });
});

describe("rutasDelDia", () => {
  const hoy = "2026-11-18";

  it("incluye las abiertas de cualquier fecha y solo las cerradas de hoy", () => {
    const abierta = ruta(1, "BBBB-22", "en_ruta", "2026-11-17", [parada(1, null)]);
    const cerradaHoy = ruta(2, "CCCC-33", "cerrada", hoy, [parada(1, "entregada")]);
    const cerradaAyer = ruta(3, "DDDD-44", "cerrada", "2026-11-17", [parada(1, "entregada")]);
    expect(rutasDelDia([abierta], [cerradaHoy, cerradaAyer], hoy).map((r) => r.id)).toEqual([1, 2]);
  });

  it("ordena primero las por cerrar, luego las abiertas y al final las cerradas", () => {
    const cerrada = ruta(1, "AAAA-11", "cerrada", hoy, [parada(1, "entregada")]);
    const enCurso = ruta(2, "BBBB-22", "en_ruta", hoy, [parada(1, null)]);
    const porCerrar = ruta(3, "CCCC-33", "en_ruta", hoy, [parada(1, "entregada")]);
    expect(rutasDelDia([enCurso, porCerrar], [cerrada], hoy).map((r) => r.id)).toEqual([3, 2, 1]);
  });
});
