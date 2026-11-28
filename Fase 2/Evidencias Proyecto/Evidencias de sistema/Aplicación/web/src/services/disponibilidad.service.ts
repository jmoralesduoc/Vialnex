import { INDISPONIBILIDADES_INICIALES } from "../data/disponibilidad";
import {
  errorReporte,
  fechaIso,
  motivoNoReportar,
  ordenarIndisponibilidades,
} from "../lib/disponibilidad";
import { esperar, generarId } from "../lib/utils";
import type { Indisponibilidad, IndisponibilidadInput } from "../types";
import { establecerEstadoCamion, listarCamiones } from "./flota.service";
import { listarRutas } from "./rutas.service";

async function camionPorId(id: string) {
  return (await listarCamiones()).find((c) => c.id === id);
}

let registros: Indisponibilidad[] = structuredClone(INDISPONIBILIDADES_INICIALES);

export async function listarIndisponibilidades(): Promise<Indisponibilidad[]> {
  await esperar(250);
  return ordenarIndisponibilidades(structuredClone(registros));
}

/** El proveedor avisa que el camión no puede salir: pasa a «no disponible» y deja de ofrecerse para rutas. */
export async function reportarIndisponibilidad(input: IndisponibilidadInput): Promise<Indisponibilidad> {
  await esperar(300);
  const error = errorReporte(input);
  if (error) throw new Error(error);
  const camion = await camionPorId(input.camionId);
  const motivo = motivoNoReportar(camion, await listarRutas({ abiertas: true }), registros);
  if (motivo || !camion) throw new Error(motivo ?? "Camión no encontrado.");

  await establecerEstadoCamion(camion, "no_disponible");
  const nuevo: Indisponibilidad = {
    id: generarId("ind"),
    camionId: input.camionId,
    motivo: input.motivo,
    detalle: input.detalle.trim(),
    desde: input.desde,
    regresoEstimado: input.regresoEstimado,
    estado: "vigente",
    hasta: null,
  };
  registros = [...registros, nuevo];
  return structuredClone(nuevo);
}

/** El camión vuelve a estar disponible para rutas. */
export async function marcarDisponible(id: string): Promise<Indisponibilidad> {
  await esperar(300);
  const registro = registros.find((r) => r.id === id);
  if (!registro) throw new Error("Registro no encontrado.");
  if (registro.estado !== "vigente") throw new Error("Este camión ya fue marcado como disponible.");

  const camion = await camionPorId(registro.camionId);
  if (camion) await establecerEstadoCamion(camion, "en_bodega");
  const resuelto: Indisponibilidad = { ...registro, estado: "resuelta", hasta: fechaIso() };
  registros = registros.map((r) => (r.id === id ? resuelto : r));
  return structuredClone(resuelto);
}
