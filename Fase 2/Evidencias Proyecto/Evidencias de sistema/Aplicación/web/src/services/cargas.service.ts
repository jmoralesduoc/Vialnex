import { cargarVentasApi } from "../api/ventas";
import {
  aplicarResultadoCarga,
  filaDesdeVenta,
  filasPorEnviar,
  ordenarCargas,
  type CargaVentas,
  type FilaImportada,
} from "../lib/cargasVentas";
import { buscarComuna } from "../lib/comunas";
import { ventaParaApi, type ResultadoImportacion } from "../lib/importarVenta";
import { generarId } from "../lib/utils";
import type { ComunaZona } from "../types";

/**
 * Historial de archivos cargados en esta sesión. Las ventas que entran quedan en la base; este historial es
 * solo la lista de archivos y se pierde al recargar la página.
 */
let cargas: CargaVentas[] = [];

export async function listarCargas(): Promise<CargaVentas[]> {
  return ordenarCargas(structuredClone(cargas));
}

/** Guarda el archivo leído en el historial, con cada venta lista o con lo que le falta. No envía nada todavía. */
export async function registrarCarga(nombreArchivo: string, resultado: ResultadoImportacion): Promise<CargaVentas> {
  const carga: CargaVentas = {
    id: generarId("carga"),
    nombreArchivo,
    fecha: new Date().toISOString(),
    filas: resultado.ventas.map((venta) => filaDesdeVenta(generarId("imp"), venta)),
    avisos: resultado.avisos,
  };
  cargas = [...cargas, carga];
  return structuredClone(carga);
}

/** Lo llama el listado cada vez que cambia el estado de sus ventas, para que el historial lo refleje. */
export function guardarFilasCarga(id: string, filas: FilaImportada[]): void {
  cargas = cargas.map((c) => (c.id === id ? { ...c, filas: structuredClone(filas) } : c));
}

/**
 * Manda en una sola llamada las ventas listas y las rechazadas; las registradas nunca se reenvían.
 * Devuelve las filas con lo que respondió la API para cada folio.
 */
export async function enviarFilas(filas: FilaImportada[], comunas: ComunaZona[]): Promise<FilaImportada[]> {
  const porEnviar = filasPorEnviar(filas);
  if (porEnviar.length === 0) return filas;
  const resultado = await cargarVentasApi(porEnviar.map((f) => ventaParaApi(f.venta)));
  return aplicarResultadoCarga(
    filas,
    new Set(porEnviar.map((f) => f.id)),
    resultado,
    (comuna) => buscarComuna(comunas, comuna)?.zonaNombre,
  );
}
