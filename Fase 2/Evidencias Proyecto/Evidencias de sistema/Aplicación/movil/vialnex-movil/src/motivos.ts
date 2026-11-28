import { api } from './api';

// PROMPT_APP_MOVIL_CONDUCTOR.md, sección 5. Vienen de la base: ninguno se escribe en el código.
export type Motivo = {
  id: number;
  nombre: string;
  // cliente, transportista o fuerza_mayor. Sirve para agrupar el selector, nunca para filtrar.
  responsabilidad: string;
};

// Se piden una vez al entrar y se guardan mientras dure la sesión.
let guardados: Motivo[] | null = null;
let pedido: Promise<Motivo[]> | null = null;

export function motivos(): Promise<Motivo[]> {
  if (guardados) return Promise.resolve(guardados);
  // Si ya hay un pedido en curso se espera ese, en vez de lanzar otro.
  pedido ??= api
    .get<Motivo[]>('/v2/motivos-entrega-fallida')
    .then(({ data }) => (guardados = data))
    .finally(() => {
      pedido = null;
    });
  return pedido;
}

// Al cerrar la sesión: la próxima persona los pide de nuevo.
export function olvidarMotivos() {
  guardados = null;
}

// «fuerza_mayor» → «Fuerza mayor». Sin tabla de nombres escrita acá.
export function responsabilidadLegible(r: string) {
  const t = r.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Grupos en el orden en que aparece cada responsabilidad en la respuesta.
export function agrupar(lista: Motivo[]) {
  const grupos = new Map<string, Motivo[]>();
  for (const m of lista) {
    if (!grupos.has(m.responsabilidad)) grupos.set(m.responsabilidad, []);
    grupos.get(m.responsabilidad)!.push(m);
  }
  return [...grupos].map(([responsabilidad, data]) => ({ responsabilidad, data }));
}
