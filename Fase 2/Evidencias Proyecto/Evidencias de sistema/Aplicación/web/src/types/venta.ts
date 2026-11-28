export interface LineaVenta {
  id: number;
  descripcion: string;
  cantidad: number;
  /** Lo calcula la base con la tarifa al registrar la venta; la web solo lo muestra. */
  precioUnitario: number;
}

/** Una venta tal como la guarda la API. El precio (`neto`, `precioUnitario`) nunca se calcula en la web. */
export interface Venta {
  id: number;
  /** Lo define la API: «registrada» al cargarla, «confirmada» cuando ya tiene orden de transporte, o «anulada». */
  estado: string;
  cliente: { nombre: string; rut: string | null };
  destinatario: string | null;
  direccion: string | null;
  comuna: string;
  /** Nombre de la zona según la comuna, p. ej. «RM urbana». */
  zona: string;
  /** YYYY-MM-DD */
  fechaDespacho: string | null;
  telefono: string | null;
  ventanaDesde: string | null;
  ventanaHasta: string | null;
  /** La API guarda ahí el folio de origen («Folio de origen: VT-03000»). */
  observaciones: string | null;
  neto: number;
  cantidadLineas: number;
  /** Solo vienen en el detalle; en el listado llega vacío (ver `cantidadLineas`). */
  lineas: LineaVenta[];
  /** Código de su orden de transporte, si ya tiene. Solo en el listado. */
  orden: string | null;
  vendedorId: string | null;
}
