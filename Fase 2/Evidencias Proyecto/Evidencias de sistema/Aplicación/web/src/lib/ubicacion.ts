import type { CamionOperacion, Ruta, UbicacionCamion } from "../types";

/** Sin una posición nueva en este tiempo, el camión se marca «sin señal». */
export const MINUTOS_SIN_SENAL = 5;

export type EstadoSenal = "en_vivo" | "sin_senal";

export function minutosDesde(iso: string, ahora: Date): number {
  return Math.max(0, (ahora.getTime() - new Date(iso).getTime()) / 60_000);
}

export function estadoSenal(ubicacion: UbicacionCamion, ahora: Date): EstadoSenal {
  return minutosDesde(ubicacion.registradaEn, ahora) > MINUTOS_SIN_SENAL ? "sin_senal" : "en_vivo";
}

/** Cuánto tarda el marcador en ir de la posición anterior a la nueva en el mapa. */
export const MS_DESLIZAMIENTO = 1_500;

export interface Punto {
  lat: number;
  lng: number;
}

/**
 * Posición del marcador en la fracción `t` (0 a 1) del trayecto entre `desde` y `hasta`. Acelera y frena suave
 * (ease-in-out), así el camión no arranca ni se detiene de golpe. Una recta en lat/lng basta: entre dos lecturas
 * seguidas el camión avanza unos pocos metros.
 */
export function posicionIntermedia(desde: Punto, hasta: Punto, t: number): Punto {
  const x = Math.min(1, Math.max(0, t));
  const suave = x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
  return { lat: desde.lat + (hasta.lat - desde.lat) * suave, lng: desde.lng + (hasta.lng - desde.lng) * suave };
}

/** «ahora», «hace 3 min», «hace 2 h». */
export function textoUltimaSenal(ubicacion: UbicacionCamion, ahora: Date): string {
  const minutos = Math.floor(minutosDesde(ubicacion.registradaEn, ahora));
  if (minutos < 1) return "ahora";
  if (minutos < 60) return `hace ${minutos} min`;
  return `hace ${Math.floor(minutos / 60)} h`;
}

/** Estado de un camión en la lista de ubicación. `sin_senal` incluye al que salió y todavía no mandó ninguna posición. */
export type EstadoFlota = "en_ruta" | "sin_senal" | "entregado" | "en_bodega";

/** En el orden en que se ordena la lista y se muestran los filtros. */
export const ORDEN_ESTADO_FLOTA: EstadoFlota[] = ["en_ruta", "sin_senal", "entregado", "en_bodega"];

export const ETIQUETA_ESTADO_FLOTA: Record<EstadoFlota, string> = {
  en_ruta: "En ruta",
  sin_senal: "Sin señal",
  entregado: "Entregado",
  en_bodega: "En bodega",
};

export interface FilaUbicacion {
  patente: string;
  estado: EstadoFlota;
  ubicacion: UbicacionCamion | null;
  /** Nombre del recorrido en Monitoreo; no existe para un camión que solo se conoce por su posición. */
  rutaNombre: string | null;
  /** La ruta abierta del camión en la API: de ahí salen el conductor y el enlace al detalle. */
  ruta: Ruta | null;
  entregados: number | null;
  total: number | null;
  /** Lo que Monitoreo marcó del camión («Ventana 9–11 en riesgo»...). */
  observaciones: string[];
}

/**
 * Une lo que se sabe de cada camión: su avance (Monitoreo), su ruta y conductor (API de rutas) y su posición.
 * Un camión con ruta en curso que no mandó nada, o lo mandó hace más de `MINUTOS_SIN_SENAL`, queda «sin señal».
 */
export function armarFilasUbicacion(
  operacion: CamionOperacion[],
  ubicaciones: UbicacionCamion[],
  rutas: Ruta[],
  ahora: Date,
): FilaUbicacion[] {
  const rutaAbierta = (patente: string) =>
    rutas.find((r) => r.vehiculo.patente === patente && r.estado === "en_ruta") ??
    rutas.find((r) => r.vehiculo.patente === patente && r.estado === "planificada") ??
    null;
  const conSenal = (u: UbicacionCamion | null): EstadoFlota =>
    u && estadoSenal(u, ahora) === "en_vivo" ? "en_ruta" : "sin_senal";

  const filas: FilaUbicacion[] = operacion.map((c) => {
    const ubicacion = ubicaciones.find((u) => u.patente === c.patente) ?? null;
    const estado: EstadoFlota =
      c.estado === "en_bodega" ? "en_bodega" : c.estado === "entregado" ? "entregado" : conSenal(ubicacion);
    return {
      patente: c.patente,
      estado,
      ubicacion,
      rutaNombre: c.ruta,
      ruta: rutaAbierta(c.patente),
      entregados: c.bultosEntregados,
      total: c.bultosTotales,
      observaciones: c.observaciones,
    };
  });

  for (const u of ubicaciones) {
    if (operacion.some((c) => c.patente === u.patente)) continue;
    filas.push({
      patente: u.patente,
      estado: conSenal(u),
      ubicacion: u,
      rutaNombre: null,
      ruta: rutaAbierta(u.patente),
      entregados: null,
      total: null,
      observaciones: [],
    });
  }

  return filas.sort(
    (a, b) =>
      ORDEN_ESTADO_FLOTA.indexOf(a.estado) - ORDEN_ESTADO_FLOTA.indexOf(b.estado) || a.patente.localeCompare(b.patente),
  );
}

const sinTildes = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Por estado y por texto: patente, conductor o nombre de la ruta, sin distinguir tildes ni mayúsculas. */
export function filtrarFilas(filas: FilaUbicacion[], estado: EstadoFlota | "todos", busqueda: string): FilaUbicacion[] {
  const buscado = sinTildes(busqueda.trim());
  return filas.filter(
    (f) =>
      (estado === "todos" || f.estado === estado) &&
      (!buscado ||
        [f.patente, f.ruta?.conductor?.nombre, f.rutaNombre, f.ruta?.codigo].some((t) => t && sinTildes(t).includes(buscado))),
  );
}

export function contarPorEstado(filas: FilaUbicacion[]): Record<EstadoFlota, number> {
  const cuenta: Record<EstadoFlota, number> = { en_ruta: 0, sin_senal: 0, entregado: 0, en_bodega: 0 };
  for (const f of filas) cuenta[f.estado] += 1;
  return cuenta;
}
