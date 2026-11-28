import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { ETIQUETA_AREA, ORDEN_AREAS, modulosDisponibles } from "../../routes/modulos";
import { BotonAvisos } from "./BotonAvisos";
import { BotonTema } from "./BotonTema";
import { Logo } from "./Logo";
import { MenuArea } from "./MenuArea";

interface TopbarProps {
  onAbrirMenu: () => void;
}

export function Topbar({ onAbrirMenu }: TopbarProps) {
  const { sesion, logout } = useAuth();
  const { pathname } = useLocation();
  if (!sesion) return null;

  const modulos = modulosDisponibles(sesion.usuario.modulos);

  // Determina a qué área pertenece la ruta actual para resaltar su grupo en el riel.
  const moduloActivo = modulos.find(
    (m) => pathname === m.path || (m.path !== "/usuarios" && pathname.startsWith(`${m.path}/`)) || (m.id === "usuarios" && pathname.startsWith("/usuarios") && !pathname.startsWith("/usuarios/roles")),
  );

  return (
    <header className="border-b border-border bg-asfalto text-white">
      {/* Nivel 1: Cabezal de tablero sobre asfalto */}
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-2.5 md:px-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onAbrirMenu}
            aria-label="Abrir menú"
            className="inline-flex h-8 w-8 items-center justify-center border border-white/20 text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta md:hidden"
          >
            ☰
          </button>

          <Link
            to="/panel"
            className="flex items-baseline gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ruta"
          >
            <Logo />
          </Link>

          <span className="hidden h-4 w-px bg-white/20 md:inline-block" aria-hidden="true" />

          <NavLink
            to="/panel"
            end
            className={({ isActive }) =>
              `hidden px-2.5 py-1 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta md:inline-block ${
                isActive ? "bg-ruta text-white" : "text-white/75 hover:text-white"
              }`
            }
          >
            Inicio
          </NavLink>
        </div>

        <div className="flex items-center gap-3">
          <BotonAvisos />
          <BotonTema />

          <span className="hidden h-4 w-px bg-white/20 sm:inline-block" aria-hidden="true" />

          <div className="hidden items-baseline gap-2 sm:flex">
            <span className="text-[13px] font-semibold text-white">{sesion.usuario.nombre}</span>
          </div>

          <Link
            to="/mi-cuenta"
            className="text-[13px] font-medium text-white/80 underline-offset-4 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
          >
            Mi cuenta
          </Link>

          <button
            type="button"
            onClick={logout}
            className="border border-white/25 px-2.5 py-1 text-[13px] font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      {/* Nivel 2: Riel horizontal de pantallas agrupadas por área (sin barra lateral izquierda) */}
      {modulos.length > 0 ? (
        <nav
          aria-label="Módulos de operación"
          className="hidden border-t border-white/10 bg-tiza text-ink md:block"
        >
          <div className="mx-auto flex max-w-[1600px] items-center gap-x-6 px-6">
            {ORDEN_AREAS.map((area) => {
              const delArea = modulos.filter((m) => m.area === area);
              if (delArea.length === 0) return null;

              return (
                <div key={area} className={area === "acceso" ? "ml-auto" : undefined}>
                  <MenuArea
                    etiqueta={ETIQUETA_AREA[area]}
                    modulos={delArea}
                    activa={moduloActivo?.area === area}
                    alineadoDerecha={area === "acceso"}
                  />
                </div>
              );
            })}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
