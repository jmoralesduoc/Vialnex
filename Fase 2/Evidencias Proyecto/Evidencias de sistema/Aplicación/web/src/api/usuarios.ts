import { peticion } from "./cliente";

export interface UsuarioApi {
  id: number;
  nombre: string;
  email: string;
  rut: string | null;
  telefono: string | null;
  activo: boolean;
  /** Puede entrar a la página web. */
  web: boolean;
  /** Puede entrar a la app móvil. */
  movil: boolean;
  creado_en: string;
  roles: string[];
  /** Todavía no creó su contraseña: no ha hecho el primer ingreso. */
  clave_pendiente: boolean;
}

export interface UsuarioCreadoApi extends UsuarioApi {
  claveEnviadaPorCorreo: boolean;
  /** Viene si la invitación no salió. La cuenta igual quedó creada: es un aviso, no un error. */
  avisoCorreo?: string;
}

export interface LoginApi {
  token: string;
  /** `modulos`: unión de los módulos de los roles web de la persona; con eso se arma el menú. */
  usuario: Pick<UsuarioApi, "id" | "nombre" | "email" | "roles"> & { modulos: string[] };
}

/** Sin clave: la API manda la invitación y la persona crea su contraseña al primer ingreso. */
export interface CrearUsuarioApi {
  nombre: string;
  email: string;
  /** Tal como lo escribió la persona; la API valida el dígito verificador y lo normaliza. */
  rut: string;
  telefono?: string;
  roles: string[];
  activo: boolean;
  web: boolean;
  movil: boolean;
}

export function loginApi(email: string, clave: string): Promise<LoginApi> {
  return peticion<LoginApi>("POST", "/v2/auth/login", { cuerpo: { email, clave, plataforma: "web" } });
}

export async function listarUsuariosApi(): Promise<UsuarioApi[]> {
  const respuesta = await peticion<UsuarioApi[] | { datos: UsuarioApi[] }>("GET", "/v2/usuarios", {
    consulta: { limite: 200 },
  });
  return Array.isArray(respuesta) ? respuesta : respuesta.datos;
}

/** Lo que acepta el PUT. `roles` reemplaza el conjunto completo: van todos los que quedan, no las diferencias. */
export type ModificarUsuarioApi = Partial<CrearUsuarioApi>;

export interface UsuarioDetalleApi extends UsuarioApi {
  /** Lo escribe un disparador de la base: cambia con cualquier UPDATE que modifique algo, venga de donde venga. */
  modificado_en: string | null;
  /** Quién hizo el cambio desde la aplicación; null con fecha = el cambio no pasó por la aplicación. */
  modificado_por_nombre: string | null;
  /** Va aparte de `modificado_en`: iniciar sesión no cuenta como modificación. */
  ultimo_acceso_en: string | null;
  /** Unión de los módulos de sus roles web. */
  modulos: string[];
}

export function obtenerUsuarioApi(id: number): Promise<UsuarioDetalleApi> {
  return peticion<UsuarioDetalleApi>("GET", `/v2/usuarios/${id}`);
}

export function modificarUsuarioApi(id: number, datos: ModificarUsuarioApi): Promise<UsuarioApi> {
  return peticion<UsuarioApi>("PUT", `/v2/usuarios/${id}`, { cuerpo: datos });
}

export function crearUsuarioApi(datos: CrearUsuarioApi): Promise<UsuarioCreadoApi> {
  return peticion<UsuarioCreadoApi>("POST", "/v2/usuarios", { cuerpo: datos });
}

export function desactivarUsuarioApi(id: number): Promise<unknown> {
  return peticion("DELETE", `/v2/usuarios/${id}`);
}

export function reactivarUsuarioApi(id: number): Promise<unknown> {
  return peticion("PATCH", `/v2/usuarios/${id}/reactivar`);
}
