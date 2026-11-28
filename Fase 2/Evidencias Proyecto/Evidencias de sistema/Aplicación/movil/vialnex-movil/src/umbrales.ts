// Umbrales de color para las barras de ocupación del camión.
//
// SON PROVISORIOS: solo deciden el color con que se pinta la barra. No son reglas de negocio
// definidas por operaciones y no bloquean nada; quien rechaza una carga que no cabe es el servidor
// (SUPERA_PESO, SUPERA_VOLUMEN, NO_CABE_EN_VEHICULO). Cambiarlos acá cambia todas las pantallas.

import { Colores, parDeTono, Tono } from './tema/colores';

// Desde este porcentaje (inclusive) la ocupación se pinta como elevada (amarillo).
export const OCUPACION_ELEVADA_PCT = 85;

export type NivelOcupacion = 'normal' | 'elevada' | 'excedida' | 'desconocida';

// porcentaje null: al vehículo le falta esa capacidad → gris, nunca verde.
export function nivelOcupacion(porcentaje: number | null, excedido: boolean): NivelOcupacion {
  if (excedido) return 'excedida';
  if (porcentaje == null) return 'desconocida';
  if (porcentaje > 100) return 'excedida';
  if (porcentaje >= OCUPACION_ELEVADA_PCT) return 'elevada';
  return 'normal';
}

// El color sale del tema (src/tema/colores.ts): normal en primario, elevada en aviso, excedida en
// error y sin dato en gris, nunca verde.
export const TONO_NIVEL: Record<NivelOcupacion, Tono> = {
  normal: 'exito',
  elevada: 'aviso',
  excedida: 'error',
  desconocida: 'neutro',
};

// Relleno de la barra y punto de la franja.
export function colorNivel(c: Colores, nivel: NivelOcupacion) {
  return nivel === 'normal' ? c.primario : nivel === 'desconocida' ? c.tintaSuave : parDeTono(c, TONO_NIVEL[nivel]).texto;
}

export const TEXTO_NIVEL: Record<NivelOcupacion, string> = {
  normal: 'Ocupación normal',
  elevada: 'Ocupación elevada',
  excedida: 'Capacidad excedida',
  desconocida: 'Sin información',
};
