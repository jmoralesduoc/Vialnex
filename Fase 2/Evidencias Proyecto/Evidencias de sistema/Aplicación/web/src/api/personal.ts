import type { Persona } from "../types";
import { peticion } from "./cliente";

type Registro = Record<string, unknown>;

export interface FiltrosPersonalApi {
  /** `transporte` (conductores) o `bodega`. Sin rol trae los dos. */
  rol?: string;
  /** Incluye inactivos; por omisión solo activos. */
  todos?: boolean;
}

const texto = (v: unknown) => (v === null || v === undefined ? null : String(v));

function personaDesdeApi(p: Registro): Persona {
  const habitual = p.vehiculoHabitual as Registro | null | undefined;
  return {
    id: String(p.id),
    usuarioId: texto(p.usuarioId),
    nombre: String(p.nombre ?? ""),
    rut: texto(p.rut),
    email: texto(p.email),
    telefono: texto(p.telefono),
    activo: Boolean(p.activo),
    cargo: texto(p.cargo),
    licencia: texto(p.licencia),
    // La API puede mandar la fecha con hora; la ficha solo usa el día.
    licenciaVence: texto(p.licenciaVence)?.slice(0, 10) ?? null,
    vehiculoHabitual: habitual
      ? { id: String(habitual.id), patente: String(habitual.patente ?? ""), etiqueta: String(habitual.etiqueta ?? "") }
      : null,
    puedeEntrar: Boolean(p.puedeEntrar),
    accesoMovil: Boolean(p.accesoMovil),
    roles: Array.isArray(p.roles) ? p.roles.map(String) : [],
    rutaAbierta: texto(p.rutaAbierta),
    disponible: Boolean(p.disponible),
  };
}

/**
 * Conductores y bodegueros. Cada uno trae dos id: `id` es la ficha de personal (la de `conductor_id`) y
 * `usuarioId` la cuenta (la de asignar órdenes). No son intercambiables.
 */
export async function listarPersonalApi(filtros: FiltrosPersonalApi = {}): Promise<Persona[]> {
  const respuesta = await peticion<{ datos: Registro[] }>("GET", "/v2/personal", { consulta: { ...filtros } });
  return respuesta.datos.map(personaDesdeApi);
}

/** Lo propio de la ficha. El nombre y el RUT no van: se copian de la cuenta. */
export interface DatosFichaApi {
  cargo: string;
  licencia: string | null;
  licencia_vence: string | null;
  /** Sin la petición 24 en la base, mandarlo en el PUT responde 422; en el POST se ignora. */
  vehiculo_habitual_id: number | null;
}

/** 409 `PERSONAL_YA_EXISTE` si la cuenta ya tiene ficha. */
export async function crearPersonalApi(usuarioId: number, datos: DatosFichaApi): Promise<Persona> {
  return personaDesdeApi(await peticion<Registro>("POST", "/v2/personal", { cuerpo: { usuario_id: usuarioId, ...datos } }));
}

/** `id` es el de la ficha. Licencia, vencimiento y camión habitual se reemplazan: null los borra. */
export async function modificarPersonalApi(id: number, datos: DatosFichaApi & { activo: boolean }): Promise<Persona> {
  return personaDesdeApi(await peticion<Registro>("PUT", `/v2/personal/${id}`, { cuerpo: datos }));
}
