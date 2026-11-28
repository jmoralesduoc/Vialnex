import { api, ErrorApi, mensajeDeError } from './api';
import { subirArchivo } from './archivos';
import type { Camion } from './vehiculos';

// Avance que devuelven el listado, el detalle y las operaciones de carga. Todas las cifras de avance
// salen de acá: la app no las calcula ni las mezcla con las posiciones que tiene en memoria.
export type Avance = {
  posiciones: number;
  cargadas: number;
  pendientes: number;
  // Sin stock más dañadas, como antes. La app muestra las dos por separado: lo que no estaba lo busca
  // bodega y lo que llegó roto lo reclama compras.
  excluidas: number;
  // Posiciones que no estaban.
  sinStock: number;
  // Posiciones que llegaron rotas.
  danadas: number;
  bultos: number;
  bultosCargados: number;
  // Lo que falta por subir, en bultos: el número principal de la carga. Lo calcula la API.
  bultosPendientes: number;
  // En posiciones (un escaneo es una posición).
  porcentaje: number;
  // El mismo avance en bultos; acompaña a bultosPendientes.
  porcentajeBultos: number;
  // Si la carga se puede cerrar. La regla vive en la API: la app no la deduce.
  cerrable: boolean;
  // Todo quedó excluido (sin stock o dañado) y no subió nada.
  sinCarga: boolean;
};

// Fila de GET /v2/ordenes (PROMPT_APP_MOVIL.md, sección 3.1).
export type OrdenResumen = {
  id: number;
  codigo: string;
  estado: string;
  creada_en: string;
  carga_confirmada_en: string | null;
  rutaCodigo: string | null;
  // Distinto de null: la orden es una reposición de esa otra.
  ordenOrigenCodigo: string | null;
  creadaPor: { id: number; nombre: string };
  // Quién es responsable de cargarla. En la lista «mías» siempre es quien está en sesión.
  asignadaA: { id: number; nombre: string; desde: string } | null;
  // El camión en que los bultos subieron de verdad. No es el de la ruta (rutaCodigo).
  vehiculoCarga: { id: number; patente: string } | null;
  avance: Avance;
};

export type Pagina<T> = { datos: T[]; total: number; pagina: number; tamano: number };

// Cola de la bodega: solo las asignadas a quien está en sesión.
// El «yo» lo resuelve el servidor contra el token; la app nunca manda el id.
// tamano 200 es el máximo de la API; si hay más, la pantalla lo avisa.
export async function ordenesEnBodega(): Promise<Pagina<OrdenResumen>> {
  const { data } = await api.get<Pagina<OrdenResumen>>('/v2/ordenes', {
    params: { estado: 'en_bodega', asignada_a: 'yo', tamano: 200 },
  });
  return data;
}

// Detalle (sección 3.2).
export type Guia = {
  id: number;
  numero: string;
  cliente: string;
  destinatario: string;
  direccion_destino: string;
  // null en ventas viejas.
  comuna_destino: string | null;
  zona: string;
  telefono_destino: string;
  fecha_programada: string;
  ventana_desde: string | null;
  ventana_hasta: string | null;
};

export type EstadoPosicion = 'pendiente' | 'cargada' | 'sin_stock' | 'danada';

export type PosicionOrden = {
  id: number;
  guia_id: number;
  guia_numero: string;
  codigo_barras: string;
  cantidad_bultos: number;
  estado: EstadoPosicion;
  foto_url: string | null;
  marcada_en: string | null;
  marcada_por_nombre: string | null;
  observaciones: string | null;
  descripcion: string;
  cantidad: number;
  largo_cm: number;
  ancho_cm: number;
  alto_cm: number;
  peso_kg: number;
};

export type OrdenDetalle = OrdenResumen & { guias: Guia[]; posiciones: PosicionOrden[] };

// Por código, no por id: es lo que está impreso en el papel del bodeguero.
export async function detalleOrden(codigo: string): Promise<OrdenDetalle> {
  const { data } = await api.get<OrdenDetalle>(`/v2/ordenes/${encodeURIComponent(codigo)}`);
  return data;
}

// La orden no es de quien carga, ya no existe o ya se cerró: aquí no hay nada que hacer.
export function ordenFuera(codigo?: string) {
  return (
    codigo === 'ORDEN_CERRADA' ||
    codigo === 'ORDEN_NO_EXISTE' ||
    codigo === 'ORDEN_DE_OTRO' ||
    codigo === 'ORDEN_SIN_ASIGNAR'
  );
}

// El bloque camion de una respuesta de error, si viene.
export function camionDe(cuerpo: unknown): Camion | undefined {
  return (cuerpo as { camion?: Camion } | undefined)?.camion ?? undefined;
}

// Escanear (sección 4.1). El resultado dice qué tiene que hacer la pantalla; se decide por codigo.
export type ResultadoEscaneo =
  | { tipo: 'cargada'; mensaje: string; posicionId: number; avance: Avance; camion?: Camion }
  // POSICION_YA_CARGADA: suele ser otra persona cargando la misma orden; trae el avance al día.
  | { tipo: 'repetida'; mensaje: string; avance?: Avance; camion?: Camion }
  // SUPERA_PESO / SUPERA_VOLUMEN: la pieza va en el próximo viaje. Se deja pendiente y se cierra parcial.
  | { tipo: 'sin_espacio'; mensaje: string; camion?: Camion }
  // NO_CABE_EN_VEHICULO: no entra en ESTE camión nunca. La salida es cambiar de vehículo.
  | { tipo: 'no_cabe'; mensaje: string; camion?: Camion }
  // ORDEN_SIN_VEHICULO: falta elegir el camión (sección 4.0).
  | { tipo: 'sin_vehiculo'; mensaje: string }
  // POSICION_YA_MARCADA: ya está sin stock o dañada. La pantalla ofrece corregirla ahí mismo; el
  // texto del servidor no se muestra: manda a corregir en otro lado, y la corrección ya está en la app.
  | { tipo: 'marcada'; mensaje: string; posicionId?: number }
  // ORDEN_CERRADA, ORDEN_NO_EXISTE, ORDEN_DE_OTRO, ORDEN_SIN_ASIGNAR: se vuelve a la lista.
  | { tipo: 'orden_fuera'; mensaje: string }
  // CODIGO_OTRA_ORDEN, CODIGO_DESCONOCIDO, red, etc.: el mensaje es la pista.
  | { tipo: 'error'; mensaje: string };

// ordenId es el id numérico del detalle: el contrato solo asegura que el detalle acepta el código.
export async function escanear(ordenId: number, codigoBarras: string): Promise<ResultadoEscaneo> {
  try {
    const { data } = await api.post<{ mensaje: string; posicionId: number; avance: Avance; camion?: Camion }>(
      `/v2/ordenes/${ordenId}/escanear`,
      { codigo_barras: codigoBarras }
    );
    return { tipo: 'cargada', ...data };
  } catch (e) {
    if (!(e instanceof ErrorApi)) return { tipo: 'error', mensaje: mensajeDeError(e) };
    const camion = camionDe(e.cuerpo);
    if (ordenFuera(e.codigo)) return { tipo: 'orden_fuera', mensaje: e.message };
    switch (e.codigo) {
      case 'POSICION_YA_CARGADA':
        return { tipo: 'repetida', mensaje: e.message, avance: (e.cuerpo as { avance?: Avance })?.avance, camion };
      case 'SUPERA_PESO':
      case 'SUPERA_VOLUMEN':
        return { tipo: 'sin_espacio', mensaje: e.message, camion };
      case 'NO_CABE_EN_VEHICULO':
        return { tipo: 'no_cabe', mensaje: e.message, camion };
      case 'ORDEN_SIN_VEHICULO':
        return { tipo: 'sin_vehiculo', mensaje: e.message };
      case 'POSICION_YA_MARCADA': {
        // Si el cuerpo trae la posición, se usa; si no, la pantalla la busca por el código.
        const cuerpo = e.cuerpo as { posicionId?: number; posicion_id?: number } | undefined;
        return { tipo: 'marcada', mensaje: e.message, posicionId: cuerpo?.posicionId ?? cuerpo?.posicion_id };
      }
      default:
        return { tipo: 'error', mensaje: e.message };
    }
  }
}

// Tarea 7: subida de evidencia y registro de incidencia.
export type TipoIncidencia = 'sin_stock' | 'danada';

// La foto ya viene preparada como JPEG (fotos.ts).
export function subirEvidencia(uri: string): Promise<string> {
  return subirArchivo(uri, 'image/jpeg');
}

export async function registrarIncidencia(
  ordenId: number,
  posicionId: number,
  tipo: TipoIncidencia,
  observacion: string,
  evidenciaUrl?: string
): Promise<{ mensaje?: string; avance: Avance; camion?: Camion }> {
  const { data } = await api.post<{ mensaje?: string; avance: Avance; camion?: Camion }>(
    `/v2/ordenes/${ordenId}/posiciones/${posicionId}/incidencia`,
    {
      tipo,
      observacion,
      ...(evidenciaUrl ? { evidencia_url: evidenciaUrl } : {}),
    }
  );
  return data;
}

// Corregir una marca (PROMPT_APP_CORREGIR.md): la posición vuelve a pendiente. No borra nada: la API
// agrega un evento al historial con la nota, que es obligatoria. El avance lo recalcula el servidor.
export async function revertirPosicion(
  ordenId: number,
  posicionId: number,
  nota: string
): Promise<{ mensaje?: string; avance: Avance }> {
  const { data } = await api.post<{ mensaje?: string; avance: Avance }>(
    `/v2/ordenes/${ordenId}/posiciones/${posicionId}/revertir`,
    { nota }
  );
  return data;
}

// Tarea 8: el servidor determina si la carga es completa o parcial.
export type ResultadoCierre = {
  mensaje: string;
  estado: 'carga_confirmada' | 'carga_parcial';
  vehiculo?: { id: number; patente: string };
  requiereReposicion?: boolean;
  avance: Avance;
};

// El cuerpo va vacío: el vehículo se eligió al empezar. Solo si se terminó usando otro camión
// se manda vehiculo_id, desde «Cambiar camión» en el resumen (sección 4.3).
export async function confirmarCarga(ordenId: number, vehiculoId?: number): Promise<ResultadoCierre> {
  const { data } = await api.post<ResultadoCierre>(
    `/v2/ordenes/${ordenId}/confirmar`,
    vehiculoId ? { vehiculo_id: vehiculoId } : {}
  );
  return data;
}
