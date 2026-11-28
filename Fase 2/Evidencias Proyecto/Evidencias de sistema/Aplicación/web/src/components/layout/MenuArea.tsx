import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import type { Modulo } from "../../routes/modulos";

interface MenuAreaProps {
  etiqueta: string;
  modulos: Modulo[];
  activa: boolean;
  /** Pega el menú al borde derecho de la barra en vez del izquierdo. */
  alineadoDerecha?: boolean;
}

/** Área del riel superior: muestra solo su nombre y despliega sus pantallas al pasar el cursor o al hacer clic. */
export function MenuArea({ etiqueta, modulos, activa, alineadoDerecha = false }: MenuAreaProps) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  // En pantallas táctiles no hay «pasar por encima»: el clic abre y tocar fuera cierra.
  useEffect(() => {
    if (!abierto) return;
    const cerrarSiEsFuera = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("pointerdown", cerrarSiEsFuera);
    return () => document.removeEventListener("pointerdown", cerrarSiEsFuera);
  }, [abierto]);

  return (
    <div
      ref={raiz}
      className="relative"
      onMouseEnter={() => setAbierto(true)}
      onMouseLeave={() => setAbierto(false)}
      onBlur={(e) => {
        if (!raiz.current?.contains(e.relatedTarget as Node | null)) setAbierto(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setAbierto(false);
      }}
    >
      <button
        type="button"
        aria-expanded={abierto}
        aria-haspopup="true"
        onClick={() => setAbierto(true)}
        className={`flex items-center gap-1.5 border-b-2 px-2 py-2.5 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta ${
          activa ? "border-ruta text-ink" : "border-transparent text-text-secondary hover:text-ink"
        }`}
      >
        {etiqueta}
        <span aria-hidden="true" className={`text-[10px] transition-transform ${abierto ? "rotate-180" : ""}`}>
          ▼
        </span>
      </button>

      {abierto ? (
        <div
          className={`absolute top-full z-50 min-w-56 border border-border bg-tiza py-1 shadow-lg ${
            alineadoDerecha ? "right-0" : "left-0"
          }`}
        >
          {modulos.map((modulo) => (
            <NavLink
              key={modulo.id}
              to={modulo.path}
              end={modulo.path === "/usuarios" || modulo.path === "/dashboard"}
              onClick={() => setAbierto(false)}
              className={({ isActive }) =>
                `block border-l-2 px-3 py-2 text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ruta ${
                  isActive
                    ? "border-ruta font-semibold text-ink"
                    : "border-transparent text-text-secondary hover:bg-black/5 hover:text-ink"
                }`
              }
            >
              {modulo.nombre}
            </NavLink>
          ))}
        </div>
      ) : null}
    </div>
  );
}
