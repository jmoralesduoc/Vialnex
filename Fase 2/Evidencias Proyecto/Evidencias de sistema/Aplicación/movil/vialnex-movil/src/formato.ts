// Fechas y horas como se dicen en Chile, armadas a mano: el Intl del teléfono no siempre las
// escribe igual («viernes, 23 de octubre» con coma, o en inglés).

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

// «viernes 23 de octubre»
export function fechaLarga(d: Date = new Date()) {
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

// «23 oct»: para rangos, donde el día de la semana sobra.
export function fechaCorta(d: Date) {
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
}

// Fecha local → «2026-10-23», lo que la API espera en un parámetro de fecha. Con la hora local:
// toISOString() pasa a UTC y de noche en Chile ya sería mañana.
export function fechaIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// «2026-10-23» → la fecha local de ese día (interpretada como UTC, en Chile sería el 22).
export function desdeIso(fecha: string) {
  const [a, m, d] = fecha.split('-').map(Number);
  return a && m && d ? new Date(a, m - 1, d) : null;
}

// Medianoche local de `d` más `dias` días.
export function sumarDias(d: Date, dias: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias);
}

// «14:05»
export function horaCorta(d: Date) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// «Javier Morales» → «JM»
export function iniciales(nombre: string) {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

// «en_bodega» → «En bodega». Sin tabla de estados escrita acá: el valor viene de la API.
export function estadoLegible(estado: string) {
  const t = estado.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
