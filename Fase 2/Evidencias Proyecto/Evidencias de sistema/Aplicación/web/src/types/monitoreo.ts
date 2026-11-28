/**
 * Dónde está el camión ahora (sale de `lib/monitoreo.ts`):
 * - `en_ruta`: su ruta está en ruta y le quedan paradas sin resultado.
 * - `entregado`: su ruta está en ruta y todas las paradas tienen resultado; falta que despacho la cierre.
 * - `en_bodega`: tiene una ruta planificada, o carga órdenes que todavía no están en una ruta.
 */
export type EstadoCamionOperacion = "en_ruta" | "entregado" | "en_bodega";

export const ETIQUETA_ESTADO_CAMION_OPERACION: Record<EstadoCamionOperacion, string> = {
  en_ruta: "En ruta",
  entregado: "Entregado",
  en_bodega: "En bodega",
};

export interface CamionOperacion {
  patente: string;
  /** Código de la ruta, o «Sin ruta». */
  ruta: string;
  /** Zona de la primera parada, como la nombra la API («RM urbana»); `null` si no se reconoce. */
  zona: string | null;
  /** Bultos de las órdenes con todas sus paradas entregadas (aproximación: una entrega parcial cuenta entera). */
  bultosEntregados: number;
  bultosTotales: number;
  estado: EstadoCamionOperacion;
  /** Motivos de las paradas no entregadas: «1 no entregada · Cliente ausente». */
  observaciones: string[];
}

export interface ResumenMonitoreo {
  camionesEnRuta: number;
  bultosEntregados: number;
  entregasFallidas: number;
  camionesSobreEquilibrio: number;
  camionesEnBodega: number;
}
