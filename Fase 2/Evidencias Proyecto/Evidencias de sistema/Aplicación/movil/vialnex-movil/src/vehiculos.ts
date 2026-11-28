import { api } from './api';
import type { Avance } from './ordenes';

// Fila de GET /v2/vehiculos (PROMPT_APP_MOVIL.md, sección 4.4).
export type Vehiculo = {
  id: number;
  patente: string;
  marca: string;
  modelo: string;
  estado: string;
  // Armada por el servidor: es lo que se muestra en el selector.
  etiqueta: string;
  capacidadKg: number | null;
  capacidadM3: number | null;
};

// Ocupación del camión: viaja en cada respuesta de bodega (sección 4.1).
// La calcula el servidor; la app no repite la fórmula.
// Las capacidades y porcentajes son null cuando al vehículo le falta ese dato: nunca se leen como 0.
export type Camion = {
  patente: string | null;
  pesoKg: number;
  capacidadKg: number | null;
  porcentajePeso: number | null;
  volumenM3: number;
  capacidadM3: number | null;
  porcentajeVolumen: number | null;
  excedido: boolean;
  // Con contenido: a ese vehículo le falta un dato maestro y esa comprobación no se está haciendo.
  sinDatos: string[];
};

// GET /v2/ordenes/:id/capacidad: la ocupación de TODO el camión de la orden, sumando las órdenes
// que comparten el vehículo. La calcula el servidor; la app no suma órdenes por su cuenta.
// Campos tal como los arma BodegaService.capacidadOrden().
export type CapacidadVehiculo = Camion & {
  vehiculo_id: number;
  patente: string;
  // null cuando falta la capacidad correspondiente: «no se sabe», no «0 libres».
  pesoDisponibleKg: number | null;
  volumenDisponibleM3: number | null;
  ordenesABordo: number;
  codigosOrdenes: string | null;
};

// La lista es corta y cambia poco: se guarda mientras la app esté abierta.
// Ya viene filtrada a los operativos; la app no filtra por estado.
let guardada: Vehiculo[] | null = null;

// forzar: VEHICULO_NO_EXISTE o VEHICULO_NO_OPERATIVO dicen que la lista del teléfono quedó vieja.
export async function listarVehiculos(forzar = false): Promise<Vehiculo[]> {
  if (guardada && !forzar) return guardada;
  const { data } = await api.get<{ total: number; datos: Vehiculo[] }>('/v2/vehiculos');
  guardada = data.datos;
  return guardada;
}

// POST /v2/ordenes/:id/vehiculo: antes del primer escaneo, o a mitad de carga si el camión quedó chico.
export async function elegirVehiculo(ordenId: number, vehiculoId: number) {
  const { data } = await api.post<{
    mensaje: string;
    vehiculo: { id: number; patente: string };
    avance: Avance;
    camion: Camion;
  }>(`/v2/ordenes/${ordenId}/vehiculo`, { vehiculo_id: vehiculoId });
  return data;
}

// :id es la orden (código o id numérico), no el vehículo: el servidor resuelve el camión elegido.
// Sin camión elegido responde 422 ORDEN_SIN_VEHICULO.
export async function capacidadDeOrden(orden: string): Promise<CapacidadVehiculo> {
  const { data } = await api.get<CapacidadVehiculo>(`/v2/ordenes/${encodeURIComponent(orden)}/capacidad`);
  return data;
}

// Los dos códigos que obligan a pedir de nuevo la lista de patentes.
export function listaVieja(codigo?: string) {
  return codigo === 'VEHICULO_NO_EXISTE' || codigo === 'VEHICULO_NO_OPERATIVO';
}
