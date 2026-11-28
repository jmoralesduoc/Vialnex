import type { Id } from "./comun";

export type EstadoCamion = "en_ruta" | "en_bodega" | "no_disponible";

export const ETIQUETA_ESTADO_CAMION: Record<EstadoCamion, string> = {
  en_ruta: "En ruta",
  en_bodega: "En bodega",
  no_disponible: "No disponible",
};

/** El `codigo` de un tipo del catálogo `GET /v2/documentacion-vehicular/tipos` (p. ej. «soap»). */
export type TipoDocumento = string;

/** Un tipo del catálogo documental. La web no tiene lista propia: los tipos y sus nombres salen de la API. */
export interface TipoDocumentoVehiculo {
  codigo: TipoDocumento;
  nombre: string;
  obligatorio: boolean;
  /** Con cuántos días de anticipación avisar; `null` usa el plazo general de la web. */
  diasAlerta: number | null;
}

/**
 * El documento vigente de un tipo para un camión, según la API: el último registrado sin anular. Hay uno por cada
 * tipo activo del catálogo; si el camión no tiene ninguno, `id`, `fecha` y `archivoUrl` son `null`.
 */
export interface DocumentoCamion {
  tipo: TipoDocumento;
  nombre: string;
  diasAlerta: number | null;
  id: number | null;
  /** AAAA-MM-DD. */
  vigenteDesde: string | null;
  /** Vencimiento, AAAA-MM-DD. */
  fecha: string | null;
  /** Relativa al servidor si se subió por `/v2/archivos`: mostrarla con `urlDelServidor`. */
  archivoUrl: string | null;
}

/**
 * Un camión: mitad real y mitad simulada. Patente, capacidad y estado vienen de `GET /v2/vehiculos` y los
 * documentos de `documentacion-vehicular`; el proveedor y la indisponibilidad siguen en memoria (se pierden al
 * recargar) hasta que tengan API.
 */
export interface Camion {
  /** Id del vehículo en la API, como texto. */
  id: Id;
  patente: string;
  /** Patente · marca · modelo, armada por la API. */
  etiqueta: string;
  /** operativo, mantenimiento o fuera_servicio, según la API. */
  estadoApi: string;
  capacidadKg: number | null;
  capacidadM3: number | null;
  /** Simulado: transportista dueño del camión (la flota es externa). */
  proveedorId: Id | null;
  /** Simulado: solo se guarda `no_disponible` cuando el proveedor avisa que no puede salir. */
  estado: EstadoCamion;
  /** De la API: uno por tipo activo del catálogo, en su orden. */
  documentos: DocumentoCamion[];
}

export interface Bodeguero {
  /** La cuenta de usuario, no la ficha de personal: es lo que guarda la orden en `asignadaA`. */
  id: Id;
  nombre: string;
  /** Un bodeguero inactivo no recibe órdenes nuevas. */
  activo: boolean;
}

/** Lo simulado de un camión, que se edita en Disponibilidad y documentos. */
export interface FichaCamionInput {
  proveedorId: Id | null;
}

/** Conductor o bodeguero (`GET /v2/personal`): un usuario del sistema con rol transporte o bodega. */
export interface Persona {
  /** La ficha de personal: es lo que va en `conductor_id` y lo que trae `ruta.conductor.id`. */
  id: Id;
  /** La cuenta de usuario (`usuarios.id`), o null si la ficha no tiene cuenta. Es la de asignar órdenes y de Registro de usuarios. */
  usuarioId: Id | null;
  nombre: string;
  rut: string | null;
  email: string | null;
  telefono: string | null;
  activo: boolean;
  /** Conductor, bodeguero, etc. El nombre y el RUT son los de la cuenta; la ficha no los edita. */
  cargo: string | null;
  licencia: string | null;
  /** AAAA-MM-DD. */
  licenciaVence: string | null;
  /**
   * El camión que suele llevar. Solo sirve para proponerlo al crear una ruta: el camión que lleva hoy es el de su
   * ruta abierta, y no se muestra como «el camión de» la persona. null sin habitual o sin la petición 24 en la base.
   */
  vehiculoHabitual: { id: Id; patente: string; etiqueta: string } | null;
  /** Tiene cuenta y la cuenta está activa: puede entrar a la app. */
  puedeEntrar: boolean;
  accesoMovil: boolean;
  roles: string[];
  /** Código de la ruta abierta que tiene, deducido de las rutas. */
  rutaAbierta: string | null;
  /** Activo y sin ruta abierta: se le puede asignar una ruta nueva. */
  disponible: boolean;
}
