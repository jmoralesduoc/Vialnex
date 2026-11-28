/** Última posición conocida de un camión con ruta en curso, tal como la entrega la API (`GET /v2/rutas/ubicaciones`). */
export interface UbicacionCamion {
  patente: string;
  rutaId: number | null;
  lat: number;
  lng: number;
  velocidadKmh: number | null;
  /** Cuándo la midió el teléfono del conductor, ISO. */
  registradaEn: string;
}
