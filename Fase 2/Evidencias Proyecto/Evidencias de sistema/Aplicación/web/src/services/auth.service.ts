import type { CredencialesLogin, Sesion } from "../types";
import { ErrorApi, guardarToken } from "../api/cliente";
import { loginApi } from "../api/usuarios";
import { usuarioDeSesion } from "./usuarios.service";

export class ErrorAutenticacion extends Error {}

export async function iniciarSesion(credenciales: CredencialesLogin): Promise<Sesion> {
  try {
    // Quién entra a la web lo decide la API. Si no le corresponde ningún módulo, el panel lo dice.
    const { token, usuario } = await loginApi(credenciales.correo.trim(), credenciales.password);
    guardarToken(token);
    return { usuario: usuarioDeSesion(usuario), token };
  } catch (e) {
    if (e instanceof ErrorApi) throw new ErrorAutenticacion(e.mensajes.join(" "));
    throw e;
  }
}
