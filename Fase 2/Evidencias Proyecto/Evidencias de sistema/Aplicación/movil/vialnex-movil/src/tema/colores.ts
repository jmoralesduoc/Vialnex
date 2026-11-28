// Todos los colores de la app. Ningún archivo escribe un color a mano: lo pide acá por su nombre.
// Los trece primeros son los de las maquetas (PROMPT_APP_DISENO.md, sección 1); el resto son los
// que la app necesita además, puestos acá para que no vuelvan a quedar repetidos por archivo.
//
// La app YA NO sigue la paleta de la web (que es azul). Es una decisión tomada: manda el verde
// azulado de las capturas aprobadas (`primario` = #0F7F75, que aclara a #14968E en oscuro).
// No «arreglarlo» de vuelta hacia el azul de la web.

export type Esquema = 'claro' | 'oscuro';

export type Colores = {
  fondo: string;
  superficie: string;
  // La franja superior. Oscura en los dos temas: es la marca, no el fondo.
  encabezado: string;
  primario: string;
  tinta: string;
  tintaSuave: string;
  borde: string;
  exitoTexto: string;
  exitoFondo: string;
  avisoTexto: string;
  avisoFondo: string;
  errorTexto: string;
  errorFondo: string;

  // Texto e iconos sobre el encabezado o sobre un botón principal.
  sobreOscuro: string;
  // La línea de contexto bajo el título del encabezado: tintaSuave aclarado.
  sobreOscuroSuave: string;
  // Tarjetas y bordes dentro del encabezado (contadores del inicio, ficha del usuario).
  encabezadoTarjeta: string;
  encabezadoBorde: string;
  // El aviso dentro del encabezado: el encabezado es oscuro en los dos temas.
  avisoSobreOscuro: string;
  // Franja PM, estado de la ruta, «En proceso».
  infoTexto: string;
  infoFondo: string;
  // «Reposición de …».
  reposicionTexto: string;
  reposicionFondo: string;
  // Detrás de un panel que sube desde abajo.
  velo: string;
  // La cámara y lo que va encima de ella.
  camara: string;
  camaraBarra: string;
  camaraMira: string;
  // La firma se guarda como imagen y queda en el registro: siempre trazo oscuro sobre papel blanco,
  // sea cual sea el tema del teléfono.
  papel: string;
  trazo: string;
  marcaAgua: string;
};

const claro: Colores = {
  fondo: '#F4F8F9',
  superficie: '#FFFFFF',
  encabezado: '#0E2A3F',
  primario: '#0F7F75',
  tinta: '#15242E',
  tintaSuave: '#5B7180',
  borde: '#DCE6E9',
  exitoTexto: '#0D7C76',
  exitoFondo: '#E8F6F6',
  avisoTexto: '#9A6B16',
  avisoFondo: '#FDF3E3',
  errorTexto: '#B3261E',
  errorFondo: '#FDECEA',

  sobreOscuro: '#FFFFFF',
  sobreOscuroSuave: '#A9BCC7',
  encabezadoTarjeta: '#16384F',
  encabezadoBorde: '#24485F',
  avisoSobreOscuro: '#E0B257',
  infoTexto: '#1B5B87',
  infoFondo: '#E3EEF7',
  reposicionTexto: '#5B3A82',
  reposicionFondo: '#EFE6F8',
  velo: 'rgba(0,0,0,0.5)',
  camara: '#000000',
  camaraBarra: 'rgba(14,42,63,0.75)',
  camaraMira: 'rgba(255,255,255,0.85)',
  papel: '#FFFFFF',
  trazo: '#0E2A3F',
  marcaAgua: '#C3CED6',
};

const oscuro: Colores = {
  fondo: '#0B1A25',
  superficie: '#122B3C',
  encabezado: '#0E2A3F',
  primario: '#14968E',
  tinta: '#EAF2F4',
  tintaSuave: '#9FB3BE',
  borde: '#1E3B4D',
  exitoTexto: '#4FD1C5',
  exitoFondo: '#10332F',
  avisoTexto: '#E0B257',
  avisoFondo: '#33280F',
  errorTexto: '#F2B8B5',
  errorFondo: '#3B1512',

  sobreOscuro: '#FFFFFF',
  sobreOscuroSuave: '#A9BCC7',
  encabezadoTarjeta: '#16384F',
  encabezadoBorde: '#24485F',
  avisoSobreOscuro: '#E0B257',
  infoTexto: '#8EC2EA',
  infoFondo: '#132E44',
  reposicionTexto: '#CDB5EA',
  reposicionFondo: '#2C1F3D',
  velo: 'rgba(0,0,0,0.6)',
  camara: '#000000',
  camaraBarra: 'rgba(14,42,63,0.75)',
  camaraMira: 'rgba(255,255,255,0.85)',
  papel: '#FFFFFF',
  trazo: '#0E2A3F',
  marcaAgua: '#C3CED6',
};

export const PALETAS: Record<Esquema, Colores> = { claro, oscuro };

// Pares texto/fondo de las etiquetas de estado.
export type Tono = 'exito' | 'aviso' | 'error' | 'info' | 'neutro';

export function parDeTono(c: Colores, tono: Tono): { texto: string; fondo: string } {
  switch (tono) {
    case 'exito': return { texto: c.exitoTexto, fondo: c.exitoFondo };
    case 'aviso': return { texto: c.avisoTexto, fondo: c.avisoFondo };
    case 'error': return { texto: c.errorTexto, fondo: c.errorFondo };
    case 'info': return { texto: c.infoTexto, fondo: c.infoFondo };
    case 'neutro': return { texto: c.tintaSuave, fondo: c.borde };
  }
}
