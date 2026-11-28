const FORMATEADOR_CLP = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

export function formatearCLP(valor: number): string {
  return FORMATEADOR_CLP.format(valor);
}

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function analizarFecha(fechaIso: string): Date {
  if (SOLO_FECHA.test(fechaIso)) {
    const partes = fechaIso.split("-");
    const anio = Number(partes[0]);
    const mes = Number(partes[1]);
    const dia = Number(partes[2]);
    return new Date(anio, mes - 1, dia);
  }
  return new Date(fechaIso);
}

export function formatearFecha(fechaIso: string): string {
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(analizarFecha(fechaIso));
}

export function formatearFechaHora(fechaIso: string): string {
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(fechaIso));
}

function acortarHora(hora: string): string {
  const limpia = hora.trim().slice(0, 5);
  return limpia.endsWith(":00") ? limpia.slice(0, 2) : limpia;
}

/**
 * Formato único de ventana horaria en listas de ventas y paradas: `09–12`, `14–18`, `libre`.
 */
export function formatearVentana(desde: string | null | undefined, hasta: string | null | undefined): string {
  const d = desde?.trim() ? acortarHora(desde) : "";
  const h = hasta?.trim() ? acortarHora(hasta) : "";
  if (d && h) return `${d}–${h}`;
  if (d) return `${d}–`;
  if (h) return `–${h}`;
  return "libre";
}

/**
 * Folio visible de una venta: si viene de una carga con «Folio de origen: VT-03000» en observaciones,
 * muestra ese código; si no, `#id`.
 */
export function folioDeVenta(venta: { id: number; observaciones?: string | null }): string {
  const coincidencia = venta.observaciones?.match(/Folio de origen:\s*([^\s·,;]+)/i);
  if (coincidencia?.[1]) return coincidencia[1];
  return `#${venta.id}`;
}
