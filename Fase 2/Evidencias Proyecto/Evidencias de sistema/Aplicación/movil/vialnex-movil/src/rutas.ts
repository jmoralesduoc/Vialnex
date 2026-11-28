import { api } from './api';

// PROMPT_APP_MOVIL_CONDUCTOR.md (sección 3) y PROMPT_APP_CONDUCTOR_RECORRIDO.md.
export type Franja = 'AM' | 'PM' | 'libre';

export type Parada = {
  id: number;
  secuencia: number;
  cliente: string;
  direccion: string;
  // Las ventas viejas no tienen comuna.
  comuna: string | null;
  telefono: string | null;
  // «09:00:00». null: el cliente no pidió ventana.
  ventanaDesde: string | null;
  ventanaHasta: string | null;
  // AM (antes de las 13:00), PM (desde las 13:00) o libre. La deduce la API de la ventana:
  // la app no la calcula a partir de las horas.
  franja: Franja;
  guia: string;
  orden: string;
  // Bultos de esta parada que siguen arriba del camión.
  bultos: number;
  // Tiene entrega registrada, sea entregada o fallida: ya no se mueve ni se vuelve a registrar.
  resuelta: boolean;
  // La entrega registrada fue exitosa (algo se entregó).
  entregada: boolean;
};

export type Ruta = {
  id: number;
  codigo: string;
  // planificada o en_ruta: /rutas/mia solo devuelve rutas abiertas. Al cerrarse pasa a «cerrada».
  estado: string;
  // «2026-10-23»: una fecha, no un instante.
  fecha: string;
  // El camión lo planifica despacho en la web: el conductor no lo elige.
  vehiculo: { id: number; patente: string; marca: string | null; modelo: string | null };
  // Bultos a bordo de toda la ruta, contados por el servidor.
  bultos: number;
  paradas: Parada[];
};

// El recorrido va por secuencia, siempre, aunque el servidor ya lo mande así.
const enSecuencia = (r: Ruta): Ruta => ({
  ...r,
  paradas: [...r.paradas].sort((a, b) => a.secuencia - b.secuencia),
});

// La ruta abierta de quien está en sesión. Sin ruta asignada responde 404 SIN_RUTA:
// es una situación normal, no un error.
export async function miRuta(): Promise<Ruta> {
  const { data } = await api.get<Ruta>('/v2/rutas/mia');
  return enSecuencia(data);
}

// planificada → en_ruta. El conductor confirma que está en el camión planificado; no lo elige.
// Devuelve la ruta con la misma forma que /rutas/mia.
export async function iniciarRuta(id: number): Promise<Ruta> {
  const { data } = await api.post<Ruta>(`/v2/rutas/${id}/iniciar`);
  return enSecuencia(data);
}

// en_ruta → cerrada. Solo con todas las paradas resueltas; si no, 409 PARADAS_PENDIENTES.
// La ruta cerrada ya no es «la mía»: la API responde con la siguiente ruta abierta del conductor, o,
// si no tiene otra, con { mensaje } y sin paradas. Antes se ordenaba esa respuesta como si fuera una
// ruta y reventaba: la ruta sí quedaba cerrada, pero el conductor veía un error.
export async function terminarRuta(id: number): Promise<{ siguiente: Ruta | null; mensaje: string | null }> {
  const { data } = await api.post<Ruta | { mensaje?: string }>(`/v2/rutas/${id}/terminar`);
  if ('paradas' in data && Array.isArray(data.paradas)) return { siguiente: enSecuencia(data), mensaje: null };
  return { siguiente: null, mensaje: ('mensaje' in data && data.mensaje) || null };
}

// POST /v2/rutas/:id/orden. paradas: TODOS los id de la ruta, en el orden del recorrido.
// sugerir: la API agrupa por comuna respetando las franjas (no es la ruta más corta: no hay coordenadas).
// Las reglas las hace cumplir la API: FRANJA_INVALIDA (una PM antes de una AM) y PARADA_RESUELTA.
// El orden solo existe si llegó a la API: el despachador tiene que ver el mismo recorrido.
// Responde solo id, codigo y paradas (sin camión, estado ni fecha): por eso se devuelven las paradas
// y la pantalla las pone en la ruta que ya tiene. Reemplazar la ruta entera dejaba `vehiculo` sin
// definir y la pantalla se caía al primer ↑ ↓.
export async function ordenarRuta(id: number, cuerpo: { paradas: number[] } | { sugerir: true }): Promise<Parada[]> {
  const { data } = await api.post<{ paradas: Parada[] }>(`/v2/rutas/${id}/orden`, cuerpo);
  return [...data.paradas].sort((a, b) => a.secuencia - b.secuencia);
}

// ---------------------------------------------------------------------------------------------
// Reporte de rutas cerradas (PROMPT_API_CIERRE_Y_REPORTE.md, sección 3).
// ---------------------------------------------------------------------------------------------

export type ParadaCerrada = {
  id: number;
  secuencia: number;
  cliente: string;
  comuna: string | null;
  guia: string;
  // entregada: algo se entregó (puede ser parcial). fallida: no se entregó nada.
  resultado: 'entregada' | 'fallida';
  // El motivo de la parada fallida; null si se entregó.
  motivo: string | null;
  bultosEntregados: number;
  bultosDevueltos: number;
};

export type RutaCerrada = {
  id: number;
  codigo: string;
  fecha: string;
  // Instantes ISO; pueden faltar en rutas viejas.
  salidaEn: string | null;
  cierreEn: string | null;
  vehiculo: { patente: string; marca: string | null; modelo: string | null };
  paradas: ParadaCerrada[];
};

// Las rutas cerradas de quien está en sesión entre dos fechas («AAAA-MM-DD», las dos incluidas).
// Solo las propias: la API las busca por la ficha de personal del token, no por un parámetro.
export async function misRutasCerradas(desde: string, hasta: string): Promise<RutaCerrada[]> {
  const { data } = await api.get<{ datos: RutaCerrada[] }>('/v2/rutas/mias/cerradas', { params: { desde, hasta } });
  return data.datos;
}
