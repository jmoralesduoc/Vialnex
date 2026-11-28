import type { Id } from "./comun";

export interface Usuario {
  id: Id;
  nombre: string;
  rut: string;
  correo: string;
  telefono: string;
  activo: boolean;
  accesoWeb: boolean;
  accesoMovil: boolean;
  /** Aún no crea su contraseña: está pendiente de primer ingreso. */
  clavePendiente: boolean;
  /** Nombres de rol tal como los devuelve la API, web y móvil juntos. */
  roles: string[];
}

/** Fechas del detalle; el listado no las trae. */
export interface HistorialUsuario {
  creadoEn: string;
  modificadoEn: string | null;
  /** null con `modificadoEn` presente: el cambio no pasó por la aplicación (un script, un UPDATE a mano). */
  modificadoPorNombre: string | null;
  ultimoAccesoEn: string | null;
}

/** La persona conectada. `modulos` llega en el login: la unión de los módulos de sus roles web. */
export interface UsuarioSesion extends Usuario {
  modulos: string[];
}

export interface Sesion {
  usuario: UsuarioSesion;
  token: string;
}

export interface CredencialesLogin {
  correo: string;
  password: string;
}

/** Lo que edita el formulario, al crear y al modificar. Sin contraseña: la persona la crea al primer ingreso. */
export interface DatosUsuario {
  nombre: string;
  rut: string;
  correo: string;
  telefono: string;
  activo: boolean;
  accesoWeb: boolean;
  accesoMovil: boolean;
  roles: string[];
}

export function etiquetaAcceso(usuario: Usuario): string {
  if (usuario.accesoWeb && usuario.accesoMovil) return "Web y app";
  if (usuario.accesoWeb) return "Web";
  if (usuario.accesoMovil) return "App";
  return "Sin acceso";
}

