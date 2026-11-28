import { api, ErrorApi, guardarSesion } from './api';

export { ErrorApi };

// Viene de la base y decide la pantalla de inicio. Un string y no una lista cerrada: un perfil
// que esta versión no conoce se muestra como «no soportado», no se descarta en silencio.
export type Perfil = string;

// Respuesta de POST /api/v2/auth/login-movil. Los roles completos van solo dentro del token.
export type Usuario = {
  id: number;
  nombre: string;
  email: string;
  // null: sin pantalla propia (un administrador, por ejemplo); elige al entrar.
  perfil: Perfil | null;
  rolMovil: string;
};

// Respuesta de GET /api/v2/usuarios/yo
export type MisDatos = {
  id: number;
  nombre: string;
  email: string;
  // null mientras la administración no lo registre.
  rut: string | null;
  telefono: string | null;
  activo: boolean;
  movil: boolean;
  creado_en: string;
  roles: string[];
};

export async function autenticar(email: string, clave: string, recordar = true): Promise<Usuario> {
  // trim por higiene de lo que ve el usuario. Mayúsculas no: las normaliza la API.
  const correo = email.trim();

  // Sin validación ni líneas propias: los mensajes de la API ya dicen qué hacer
  // (incluido «Avise al administrador» en SIN_ROL_MOVIL y ROL_MOVIL_MULTIPLE).
  const { data } = await api.post<{ token: string; usuario: Usuario }>(
    '/v2/auth/login-movil',
    { email: correo, clave },
    { sinSesion: true }
  );

  await guardarSesion(data.token, data.usuario, recordar);
  return data.usuario;
}

// Quien nunca creó su contraseña: el login destaca «Crear mi contraseña».
export function esSinContrasena(e: unknown) {
  return e instanceof ErrorApi && e.codigo === 'CLAVE_NO_CREADA';
}

// Siempre responde lo mismo, exista o no el correo: no deducir nada de la respuesta.
export async function solicitarCodigo(email: string): Promise<string> {
  const correo = email.trim();
  // Único control local: como la API responde siempre 200, sin él se avanzaría sin correo.
  if (!correo) throw new ErrorApi('Ingresa tu correo');
  const { data } = await api.post<{ mensaje: string }>(
    '/v2/auth/clave/solicitar',
    { email: correo },
    { sinSesion: true }
  );
  return data.mensaje;
}

// Código equivocado, vencido, usado, agotado o inexistente: un solo caso a propósito,
// y en todos la salida es pedir otro. CLAVE_INVALIDA no entra acá: el código sigue vivo.
export function esCodigoInvalido(e: unknown) {
  return e instanceof ErrorApi && e.codigo === 'CODIGO_INVALIDO';
}

export async function confirmarCodigo(
  email: string,
  codigo: string,
  clave: string,
  confirmarClave: string
): Promise<string> {
  // El formato del código y las reglas de la contraseña los valida la API (400 / 422).
  // Que las dos coincidan es del formulario, no del servidor: se resuelve sin ir a la red.
  if (clave !== confirmarClave) throw new ErrorApi('La contraseña y su repetición no coinciden');

  const { data } = await api.post<{ mensaje: string }>(
    '/v2/auth/clave/confirmar',
    { email: email.trim(), codigo, clave, confirmarClave },
    { sinSesion: true }
  );
  return data.mensaje;
}

export async function misDatos(): Promise<MisDatos> {
  const { data } = await api.get('/v2/usuarios/yo');
  return data;
}

export async function cambiarClave(
  id: number,
  claveActual: string,
  clave: string,
  confirmarClave: string
): Promise<string | undefined> {
  // Las reglas de la contraseña las valida la API. Que las dos coincidan es del formulario.
  if (clave !== confirmarClave) throw new ErrorApi('La nueva contraseña y su confirmación no coinciden');

  // claveActual incorrecta → 403, lo muestra la pantalla. Un 401 acá es sesión muerta,
  // como en cualquier ruta, y lo maneja el cliente HTTP.
  // Al cambiarla, el token queda invalidado: quien llama debe cerrar la sesión.
  const { data } = await api.patch(`/v2/usuarios/${id}/clave`, { claveActual, clave, confirmarClave });
  return typeof data?.mensaje === 'string' ? data.mensaje : undefined;
}
