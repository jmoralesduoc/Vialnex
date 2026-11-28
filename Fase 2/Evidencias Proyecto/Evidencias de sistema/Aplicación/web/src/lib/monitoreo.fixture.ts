import type { CamionOperacion } from "../types";

/**
 * Solo para pruebas. Son los mismos camiones de `flota.fixture.ts` (BBCR-45, CFHK-12, …); no existen en la flota real
 * y ninguna pantalla los usa: Monitoreo sale de la API.
 */
export const OPERACION_DE_PRUEBA: CamionOperacion[] = [
  { patente: "BBCR-45", ruta: "RT-20261018-1", zona: "RM urbana", bultosEntregados: 18, bultosTotales: 24, estado: "en_ruta", observaciones: ["1 no entregada · Cliente ausente"] },
  { patente: "CFHK-12", ruta: "RT-20261018-2", zona: "RM periférica", bultosEntregados: 24, bultosTotales: 24, estado: "entregado", observaciones: [] },
  { patente: "DKRT-88", ruta: "RT-20261018-3", zona: "RM urbana", bultosEntregados: 10, bultosTotales: 20, estado: "en_ruta", observaciones: [] },
  { patente: "FVWX-77", ruta: "RT-20261019-1", zona: "Región", bultosEntregados: 0, bultosTotales: 18, estado: "en_bodega", observaciones: [] },
  { patente: "GHLM-09", ruta: "RT-20261018-4", zona: "RM periférica", bultosEntregados: 22, bultosTotales: 26, estado: "en_ruta", observaciones: [] },
  { patente: "HNQP-63", ruta: "Sin ruta", zona: null, bultosEntregados: 0, bultosTotales: 22, estado: "en_bodega", observaciones: [] },
];
