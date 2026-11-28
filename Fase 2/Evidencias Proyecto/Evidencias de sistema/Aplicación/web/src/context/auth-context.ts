import { createContext } from "react";
import type { CredencialesLogin, Sesion } from "../types";

export interface AuthContextValor {
  sesion: Sesion | null;
  iniciando: boolean;
  errorLogin: string | null;
  /** Motivo por el que la sesión se cerró sola (token rechazado, contraseña cambiada…). */
  avisoSesion: string | null;
  /** Cierra la sesión local dejando un aviso para la pantalla de ingreso. */
  cerrarConAviso: (aviso: string) => void;
  login: (credenciales: CredencialesLogin) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValor | null>(null);
