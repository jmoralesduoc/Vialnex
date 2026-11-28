import { api } from './api';

// PROMPT_APP_MOVIL_CONDUCTOR.md, secciones 4 y 6.

// PROMPT_APP_MOVIL_CONDUCTOR.md, sección 4.
export type BultoParada = {
  posicion_id: number;
  descripcion: string;
  codigo_barras: string;
  cantidad_bultos: number;
};

export type DetalleParada = {
  id: number;
  cliente: string;
  direccion: string;
  // null en ventas viejas.
  comuna: string | null;
  guia: string;
  orden: string;
  entregada: boolean;
  bultos: BultoParada[];
};

export async function detalleParada(id: number): Promise<DetalleParada> {
  const { data } = await api.get<DetalleParada>(`/v2/paradas/${id}`);
  return data;
}

// Cuerpo de POST /v2/paradas/:id/entrega (sección 6). Las dos formas válidas, sin mezclas:
// entregada lleva firma y nunca motivo de parada; fallida lleva motivo de parada y nunca firma.
export type CuerpoEntrega =
  | {
      resultado: 'entregada';
      foto_url: string;
      firma_url: string;
      observacion?: string;
      // Solo en la entrega parcial: sin la lista, el servidor marca todos entregados.
      bultos?: (
        | { posicion_id: number; resultado: 'entregada' }
        | { posicion_id: number; resultado: 'devuelta'; motivo_id: number }
      )[];
    }
  | {
      resultado: 'fallida';
      foto_url: string;
      motivo_id: number;
      observacion?: string;
      // Se omite: el servidor marca todos devueltos con el motivo de la parada.
    };

export type RespuestaEntrega = {
  entrega_id: number;
  orden: string;
  // De esta parada, en bultos físicos (suma de cantidad_bultos). Llegan siempre.
  bultos_entregados: number;
  bultos_devueltos: number;
  // De la orden: esta fue su última parada.
  orden_cerrada: boolean;
  // De la orden: hubo devoluciones; con orden_cerrada, el servidor generó una orden de reposición.
  con_observaciones: boolean;
  reposicion_id?: number | null;
};

export async function registrarEntrega(id: number, cuerpo: CuerpoEntrega): Promise<RespuestaEntrega> {
  const { data } = await api.post<RespuestaEntrega>(`/v2/paradas/${id}/entrega`, cuerpo);
  return data;
}
