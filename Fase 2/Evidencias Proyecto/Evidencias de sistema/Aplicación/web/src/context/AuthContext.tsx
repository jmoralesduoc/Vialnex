import { useEffect, useMemo, useState, type ReactNode } from "react";
import { EVENTO_SESION_VENCIDA, borrarToken } from "../api/cliente";
import { iniciarSesion } from "../services/auth.service";
import type { CredencialesLogin, Sesion } from "../types";
import { AuthContext, type AuthContextValor } from "./auth-context";

const CLAVE_ALMACENAMIENTO = "vialnex.sesion";

function leerSesionGuardada(): Sesion | null {
  try {
    const bruto = localStorage.getItem(CLAVE_ALMACENAMIENTO);
    const sesion = bruto ? (JSON.parse(bruto) as Sesion) : null;
    // Sesiones guardadas con formatos anteriores (un solo rol, o sin módulos) ya no sirven: sin
    // `modulos` el menú quedaría vacío como si no tuviera nada asignado. Se pide ingresar de nuevo.
    return sesion && Array.isArray(sesion.usuario?.roles) && Array.isArray(sesion.usuario?.modulos) ? sesion : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(() => leerSesionGuardada());
  const [iniciando, setIniciando] = useState(false);
  const [errorLogin, setErrorLogin] = useState<string | null>(null);
  const [avisoSesion, setAvisoSesion] = useState<string | null>(null);

  function guardarSesion(nueva: Sesion) {
    setSesion(nueva);
    localStorage.setItem(CLAVE_ALMACENAMIENTO, JSON.stringify(nueva));
  }

  async function login(credenciales: CredencialesLogin) {
    setIniciando(true);
    setErrorLogin(null);
    setAvisoSesion(null);
    try {
      const nuevaSesion = await iniciarSesion(credenciales);
      guardarSesion(nuevaSesion);
    } catch (error) {
      setErrorLogin(error instanceof Error ? error.message : "No se pudo iniciar sesión.");
      throw error;
    } finally {
      setIniciando(false);
    }
  }

  function logout() {
    setSesion(null);
    setAvisoSesion(null);
    localStorage.removeItem(CLAVE_ALMACENAMIENTO);
    borrarToken();
  }

  function cerrarConAviso(aviso: string) {
    setSesion(null);
    setAvisoSesion(aviso);
    localStorage.removeItem(CLAVE_ALMACENAMIENTO);
    borrarToken();
  }

  // El cliente HTTP avisa cuando el servidor rechaza el token (vence a las 8 h,
  // se cambió la contraseña desde otro equipo o desactivaron la cuenta).
  useEffect(() => {
    function alVencer(evento: Event) {
      const motivo = (evento as CustomEvent<string | undefined>).detail;
      setAvisoSesion(motivo ?? "La sesión ya no es válida. Vuelve a iniciar sesión.");
      setSesion(null);
      localStorage.removeItem(CLAVE_ALMACENAMIENTO);
    }
    window.addEventListener(EVENTO_SESION_VENCIDA, alVencer);
    return () => window.removeEventListener(EVENTO_SESION_VENCIDA, alVencer);
  }, []);

  const valor = useMemo<AuthContextValor>(
    () => ({ sesion, iniciando, errorLogin, avisoSesion, cerrarConAviso, login, logout }),
    [sesion, iniciando, errorLogin, avisoSesion],
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
