import { borrarToken, peticion } from "./cliente";

interface Mensaje {
  mensaje: string;
}

/**
 * Pide un código al correo indicado.
 *
 * Sirve para crear la contraseña la primera vez y para recuperarla: es el mismo
 * mecanismo. La API responde siempre 200, exista o no el correo, así que la
 * respuesta no debe usarse para deducir si la cuenta existe.
 */
export function solicitarCodigoApi(email: string): Promise<Mensaje> {
  return peticion<Mensaje>("POST", "/v2/auth/clave/solicitar", { cuerpo: { email } });
}

/** Confirma el código y deja la contraseña nueva. */
export function confirmarCodigoApi(
  email: string,
  codigo: string,
  clave: string,
  confirmarClave: string,
): Promise<Mensaje> {
  return peticion<Mensaje>("POST", "/v2/auth/clave/confirmar", {
    cuerpo: { email, codigo, clave, confirmarClave },
  });
}

/**
 * Cambia la contraseña del usuario conectado.
 *
 * Al completarse, el servidor invalida el token actual; se borra acá para que la
 * siguiente petición no devuelva 401.
 */
export async function cambiarMiClaveApi(
  id: number,
  claveActual: string,
  clave: string,
  confirmarClave: string,
): Promise<Mensaje> {
  const respuesta = await peticion<Mensaje>("PATCH", `/v2/usuarios/${id}/clave`, {
    cuerpo: { claveActual, clave, confirmarClave },
    // Si la API responde 401 por la contraseña actual mal escrita, se muestra en el formulario.
    sinCierreDeSesion: true,
  });
  borrarToken();
  return respuesta;
}

/** Datos del usuario conectado. */
export function misDatosApi(): Promise<{ nombre?: string; email?: string; roles?: string[] }> {
  return peticion("GET", "/v2/usuarios/yo");
}
