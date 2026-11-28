import { peticion } from "./cliente";

export interface VehiculoApi {
  id: number;
  patente: string;
  marca: string | null;
  modelo: string | null;
  /** operativo, mantenimiento o fuera_servicio. */
  estado: string;
  /** Lista para los selectores: patente · marca · modelo. Viene armada de la API. */
  etiqueta: string;
  capacidadKg: number | null;
  capacidadM3: number | null;
}

/** Por omisión la API devuelve solo los operativos (los únicos que pueden recibir carga); `todos` trae la lista completa. */
export async function listarVehiculosApi(todos = false): Promise<VehiculoApi[]> {
  const respuesta = await peticion<{ datos: VehiculoApi[] }>("GET", "/v2/vehiculos", {
    consulta: { estado: todos ? "todos" : undefined },
  });
  return respuesta.datos;
}
