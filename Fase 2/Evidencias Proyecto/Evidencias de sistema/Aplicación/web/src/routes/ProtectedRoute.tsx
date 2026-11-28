import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

interface ProtectedRouteProps {
  /** Id del catálogo de `modulos.ts`; la sesión trae los módulos de la persona desde el login. */
  modulo?: string;
  children: ReactNode;
}

export function ProtectedRoute({ modulo, children }: ProtectedRouteProps) {
  const { sesion } = useAuth();

  if (!sesion) {
    return <Navigate to="/login" replace />;
  }

  if (modulo && !sesion.usuario.modulos.includes(modulo)) {
    return <Navigate to="/panel" replace />;
  }

  return children;
}
