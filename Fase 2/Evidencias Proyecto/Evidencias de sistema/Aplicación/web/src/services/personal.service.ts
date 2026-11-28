import { ErrorApi } from "../api/cliente";
import { crearPersonalApi, listarPersonalApi, modificarPersonalApi, type DatosFichaApi } from "../api/personal";
import type { Persona } from "../types";

/**
 * Conductores y bodegueros. Quién es qué lo decide la API con `?rol=`: la web no compara nombres de rol.
 * Se administran en Registro de usuarios, no aquí.
 */
const ROL_CONDUCTOR = "transporte";
const ROL_BODEGUERO = "bodega";

/**
 * El `perfilMovil` de los roles de conductor. No es un nombre de rol: es uno de los dos valores que admite
 * `roles.perfil_movil` (restricción `vn_rol_perfil_movil`), y es el que abre la pantalla de rutas en la app.
 */
export const PERFIL_CONDUCTOR = "transporte";

/** Con `todos`, incluye inactivos. `disponible` dice si se le puede asignar una ruta nueva. */
export function listarConductores(todos = false): Promise<Persona[]> {
  return listarPersonalApi({ rol: ROL_CONDUCTOR, todos });
}

export function listarPersonasBodega(todos = false): Promise<Persona[]> {
  return listarPersonalApi({ rol: ROL_BODEGUERO, todos });
}

/** La ficha de una cuenta, o null si no tiene. No hay filtro por cuenta en la API: se busca en el listado completo. */
export async function obtenerFichaDeUsuario(usuarioId: string): Promise<Persona | null> {
  const personal = await listarPersonalApi({ todos: true });
  return personal.find((p) => p.usuarioId === usuarioId) ?? null;
}

export interface DatosFicha {
  cargo: string;
  licencia: string;
  licenciaVence: string;
  /** Id del vehículo, o "" sin camión habitual. */
  vehiculoHabitualId: string;
  activo: boolean;
}

export interface FichaGuardada {
  ficha: Persona;
  /** La ficha quedó guardada, pero sin el camión habitual (la base todavía no tiene la petición 24). */
  avisoHabitual?: string;
}

function datosApi(d: DatosFicha): DatosFichaApi {
  return {
    cargo: d.cargo.trim(),
    licencia: d.licencia.trim() || null,
    licencia_vence: d.licenciaVence || null,
    vehiculo_habitual_id: d.vehiculoHabitualId ? Number(d.vehiculoHabitualId) : null,
  };
}

async function modificar(id: string, d: DatosFicha): Promise<FichaGuardada> {
  const datos = { ...datosApi(d), activo: d.activo };
  try {
    return { ficha: await modificarPersonalApi(Number(id), datos) };
  } catch (e) {
    // Sin la columna del camión habitual la API rechaza el PUT entero. Lo demás de la ficha se guarda igual.
    if (e instanceof ErrorApi && e.estado === 422 && datos.vehiculo_habitual_id !== null) {
      const ficha = await modificarPersonalApi(Number(id), { ...datos, vehiculo_habitual_id: null });
      return { ficha, avisoHabitual: e.message };
    }
    throw e;
  }
}

/**
 * Crea la ficha de la cuenta o, si ya tiene, la modifica. Un 409 `PERSONAL_YA_EXISTE` no es un error: la ficha ya
 * estaba (otra pestaña, o la lista estaba vieja), así que se busca y se le aplican los cambios.
 */
export async function guardarFicha(usuarioId: string, fichaId: string | null, d: DatosFicha): Promise<FichaGuardada> {
  if (fichaId) return modificar(fichaId, d);
  try {
    const ficha = await crearPersonalApi(Number(usuarioId), datosApi(d));
    // Sin la petición 24 el POST no falla: ignora el camión habitual. Se avisa para que no se dé por guardado.
    return d.vehiculoHabitualId && !ficha.vehiculoHabitual
      ? { ficha, avisoHabitual: "la base todavía no guarda el camión habitual (falta aplicar la petición 24)." }
      : { ficha };
  } catch (e) {
    if (e instanceof ErrorApi && e.codigo === "PERSONAL_YA_EXISTE") {
      const existente = await obtenerFichaDeUsuario(usuarioId);
      // El formulario no vio esa ficha: su estado se respeta.
      if (existente) return modificar(existente.id, { ...d, activo: existente.activo });
    }
    throw e;
  }
}
