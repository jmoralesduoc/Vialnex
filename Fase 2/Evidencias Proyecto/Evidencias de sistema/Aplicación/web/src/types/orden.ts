/** Estados de la orden según la base: en_bodega, carga_confirmada, carga_parcial, en_ruta, cerrada, cancelada. */
export type EstadoOrden = string;

export type EstadoPosicion = "pendiente" | "cargada" | "sin_stock" | "danada";

/** Lo calcula la base (vista v_avance_bodega). */
export interface AvanceOrden {
  posiciones: number;
  cargadas: number;
  pendientes: number;
  /** Sin stock o dañadas. */
  excluidas: number;
  bultos: number;
  bultosCargados: number;
  /** Cargadas sobre el total, 0 a 100. */
  porcentaje: number;
}

/** Una orden en `GET /v2/ordenes`. */
export interface OrdenTransporte {
  id: number;
  codigo: string;
  estado: EstadoOrden;
  creadaEn: string;
  cargaConfirmadaEn: string | null;
  rutaCodigo: string | null;
  /** Si es una reposición, el código de la orden original. */
  ordenOrigenCodigo: string | null;
  /** El camión en que se está cargando o se cargó. */
  vehiculoCarga: { id: number; patente: string } | null;
  /** El bodeguero responsable; lo guarda la API. */
  asignadaA: { id: string; nombre: string; desde: string | null } | null;
  avance: AvanceOrden;
}

/** La guía de una venta dentro de la orden, con su destino. */
export interface GuiaOrden {
  id: number;
  numero: string;
  ventaId: number;
  cliente: string;
  destinatario: string | null;
  direccion: string | null;
  comuna: string | null;
  telefono: string | null;
  fechaDespacho: string | null;
  ventanaDesde: string | null;
  ventanaHasta: string | null;
  zona: string | null;
}

/** Una posición es una línea de la venta: puede tener varios bultos y un solo código de barras. */
export interface PosicionOrden {
  id: number;
  guiaNumero: string;
  codigoBarras: string;
  cantidadBultos: number;
  estado: EstadoPosicion;
  descripcion: string;
  marcadaEn: string | null;
  marcadaPor: string | null;
  observaciones: string | null;
  fotoUrl: string | null;
}

/** `GET /v2/ordenes/:id` */
export interface DetalleOrden extends OrdenTransporte {
  guias: GuiaOrden[];
  posiciones: PosicionOrden[];
  /** La reposición que salió de esta orden, `null` si no hay. La agrega la API al detalle. */
  reposicion: { id: number; codigo: string } | null;
  /** Solo en una orden `cancelada`: el motivo, quién y cuándo. `null` en las demás. */
  cancelacion: { motivo: string | null; por: string | null; en: string } | null;
}

/** Un registro de la bitácora de carga (`GET /v2/ordenes/:id/eventos`). `tipo`: cargada, sin_stock o danada. */
export interface EventoCarga {
  id: number;
  tipo: string;
  ocurridoEn: string;
  posicionId: number;
  codigoBarras: string;
  descripcion: string;
  usuario: string;
  observacion: string | null;
  evidenciaUrl: string | null;
}

export interface EtiquetaPosicion {
  posicionId: number;
  descripcion: string;
  codigoBarras: string;
}

/** Respuesta de `POST /v2/ordenes`, con las etiquetas que hay que imprimir para escanear en bodega. */
export interface OrdenCreada {
  id: number;
  codigo: string;
  estado: string;
  guia: string | null;
  posiciones: number;
  ventaId: number;
  codigos: EtiquetaPosicion[];
}

/** Cuánto lleva el camión elegido; viaja con cada respuesta de bodega. */
export interface OcupacionCamion {
  patente: string | null;
  pesoKg: number;
  volumenM3: number;
  capacidadKg: number | null;
  capacidadM3: number | null;
  porcentajePeso: number | null;
  porcentajeVolumen: number | null;
  excedido: boolean;
}
