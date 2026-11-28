import {
  crearUsuarioApi,
  desactivarUsuarioApi,
  listarUsuariosApi,
  modificarUsuarioApi,
  obtenerUsuarioApi,
  reactivarUsuarioApi,
  type LoginApi,
  type UsuarioApi,
  type UsuarioCreadoApi,
} from "../api/usuarios";
import type { DatosUsuario, HistorialUsuario, Usuario, UsuarioSesion } from "../types";

export function usuarioDesdeApi(u: UsuarioApi): Usuario {
  return {
    id: String(u.id),
    nombre: u.nombre,
    rut: u.rut ?? "",
    correo: u.email,
    telefono: u.telefono ?? "",
    activo: u.activo,
    accesoWeb: u.web,
    accesoMovil: u.movil,
    clavePendiente: u.clave_pendiente,
    // Ningún rol se descarta: uno que la web no conozca simplemente no abre módulos.
    roles: u.roles,
  };
}

/** La respuesta del login trae menos campos; el resto no se usa en la sesión. */
export function usuarioDeSesion(u: LoginApi["usuario"]): UsuarioSesion {
  return {
    id: String(u.id),
    nombre: u.nombre,
    rut: "",
    correo: u.email,
    telefono: "",
    activo: true,
    // Si la API la dejó entrar por la web, tiene acceso web; el acceso móvil no viene en el login.
    accesoWeb: true,
    accesoMovil: false,
    // Si entró, ya tiene contraseña.
    clavePendiente: false,
    roles: u.roles,
    // Vacío es válido: entró bien y no tiene módulos asignados; el panel lo avisa.
    modulos: u.modulos,
  };
}

export async function listarUsuarios(): Promise<Usuario[]> {
  return (await listarUsuariosApi()).map(usuarioDesdeApi);
}

export async function crearUsuario(datos: DatosUsuario): Promise<UsuarioCreadoApi> {
  const telefono = datos.telefono.trim();
  return crearUsuarioApi({
    nombre: datos.nombre.trim(),
    email: datos.correo.trim().toLowerCase(),
    rut: datos.rut.trim(),
    telefono: telefono || undefined,
    roles: datos.roles,
    activo: datos.activo,
    // Explícitas siempre: lo que se ve en el formulario es lo que se envía.
    web: datos.accesoWeb,
    movil: datos.accesoMovil,
  });
}

export async function obtenerUsuario(
  id: string,
): Promise<Usuario & { historial: HistorialUsuario; modulos: string[] }> {
  const u = await obtenerUsuarioApi(Number(id));
  return {
    ...usuarioDesdeApi(u),
    modulos: u.modulos,
    historial: {
      creadoEn: u.creado_en,
      modificadoEn: u.modificado_en,
      modificadoPorNombre: u.modificado_por_nombre,
      ultimoAccesoEn: u.ultimo_acceso_en,
    },
  };
}

/** Manda el formulario completo tal como se ve; `roles` es el conjunto final, no las diferencias. */
export async function modificarUsuario(id: string, datos: DatosUsuario): Promise<void> {
  await modificarUsuarioApi(Number(id), {
    nombre: datos.nombre.trim(),
    email: datos.correo.trim().toLowerCase(),
    rut: datos.rut.trim(),
    // Vacío también se manda: si alguien borró el teléfono, tiene que quedar borrado.
    telefono: datos.telefono.trim(),
    roles: datos.roles,
    activo: datos.activo,
    web: datos.accesoWeb,
    movil: datos.accesoMovil,
  });
}

export async function cambiarEstadoUsuario(id: string, activo: boolean): Promise<void> {
  await (activo ? reactivarUsuarioApi(Number(id)) : desactivarUsuarioApi(Number(id)));
}
