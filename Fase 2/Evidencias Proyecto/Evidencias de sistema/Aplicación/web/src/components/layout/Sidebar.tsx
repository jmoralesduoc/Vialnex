import { NavLink } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { ETIQUETA_AREA, ORDEN_AREAS, modulosDisponibles } from "../../routes/modulos";
import { Logo } from "./Logo";

const CLASE_ENLACE =
  "block border-l-2 px-3 py-2 text-[15px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta";
const CLASE_ENLACE_INACTIVO = `${CLASE_ENLACE} border-transparent text-white/75 hover:bg-white/5 hover:text-white`;
const CLASE_ENLACE_ACTIVO = `${CLASE_ENLACE} border-ruta bg-white/10 font-semibold text-white`;

interface SidebarProps {
  alNavegar?: () => void;
}

export function Sidebar({ alNavegar }: SidebarProps) {
  const { sesion } = useAuth();
  if (!sesion) return null;

  const modulos = modulosDisponibles(sesion.usuario.modulos);

  return (
    <nav
      aria-label="Menú principal"
      className="flex h-full min-h-0 w-64 shrink-0 flex-col overflow-y-auto bg-asfalto px-4 py-5"
    >
      <div className="mb-5 px-2">
        <Logo />
      </div>

      <NavLink
        to="/panel"
        end
        onClick={alNavegar}
        className={({ isActive }) => (isActive ? CLASE_ENLACE_ACTIVO : CLASE_ENLACE_INACTIVO)}
      >
        Inicio
      </NavLink>

      <div className="mt-4 flex flex-col gap-4">
        {ORDEN_AREAS.map((area) => {
          const modulosDelArea = modulos.filter((modulo) => modulo.area === area);
          if (modulosDelArea.length === 0) return null;

          return (
            <div key={area} className="border-t border-white/10 pt-3">
              <p className="px-3 pb-1 text-[13px] font-semibold text-white/50">
                {ETIQUETA_AREA[area]}
              </p>
              <div className="flex flex-col gap-0.5">
                {modulosDelArea.map((modulo) => (
                  <NavLink
                    key={modulo.id}
                    to={modulo.path}
                    end={modulo.path === "/usuarios" || modulo.path === "/dashboard"}
                    onClick={alNavegar}
                    className={({ isActive }) =>
                      isActive ? CLASE_ENLACE_ACTIVO : CLASE_ENLACE_INACTIVO
                    }
                  >
                    {modulo.nombre}
                  </NavLink>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </nav>
  );
}
