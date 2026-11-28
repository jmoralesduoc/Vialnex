import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Icono } from "./Icono";
import { useFlotante } from "./useFlotante";

export interface AccionMenu {
  etiqueta: string;
  /** Si se indica, la opción es un enlace a esa ruta; si no, ejecuta `onClick`. */
  to?: string;
  onClick?: () => void;
  /** Para acciones que quitan o desactivan algo: se muestra en rojo. */
  peligro?: boolean;
  deshabilitada?: boolean;
}

interface MenuAccionesProps {
  acciones: AccionMenu[];
  /** Lo que lee un lector de pantalla, por ejemplo «Acciones de Ana Pérez». */
  etiquetaAccesible: string;
  texto?: string;
  /** Muestra solo tres puntos en vez del texto y la flecha; útil en la última columna de una tabla. */
  soloIcono?: boolean;
}

const CLASE_OPCION =
  "block w-full px-3 py-2 text-left text-sm text-ink hover:bg-bg focus:bg-bg focus:outline-none aria-disabled:pointer-events-none aria-disabled:opacity-50";

/**
 * Botón «Acciones» que despliega las opciones de una fila. El menú se dibuja fuera de la tabla (en el <body>) para que
 * el scroll horizontal de la tabla no lo recorte (ver `useFlotante`).
 */
export function MenuAcciones({ acciones, etiquetaAccesible, texto = "Acciones", soloIcono = false }: MenuAccionesProps) {
  const [abierto, setAbierto] = useState(false);
  const disparadorRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function cerrar(devolverFoco = false) {
    setAbierto(false);
    if (devolverFoco) disparadorRef.current?.focus();
  }

  const posicion = useFlotante(abierto, cerrar, disparadorRef, menuRef);

  // Al abrir, el foco pasa a la primera opción para poder usar el teclado.
  useEffect(() => {
    if (posicion) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
  }, [posicion]);

  function moverFoco(evento: React.KeyboardEvent) {
    const opciones = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [])];
    if (opciones.length === 0) return;
    const actual = opciones.indexOf(document.activeElement as HTMLElement);
    let siguiente: number | null = null;
    if (evento.key === "ArrowDown") siguiente = (actual + 1) % opciones.length;
    else if (evento.key === "ArrowUp") siguiente = (actual - 1 + opciones.length) % opciones.length;
    else if (evento.key === "Home") siguiente = 0;
    else if (evento.key === "End") siguiente = opciones.length - 1;
    if (siguiente === null) return;
    evento.preventDefault();
    opciones[siguiente]?.focus();
  }

  return (
    <>
      <button
        ref={disparadorRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={etiquetaAccesible}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        className={
          soloIcono
            ? "inline-flex size-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            : "inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        }
      >
        {soloIcono ? (
          <Icono nombre="puntos" tamano={20} strokeWidth={3} />
        ) : (
          <>
            {texto}
            <Icono nombre="chevron" tamano={16} className={`transition-transform ${abierto ? "rotate-180" : ""}`} />
          </>
        )}
      </button>

      {abierto
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={etiquetaAccesible}
              onKeyDown={moverFoco}
              style={{ top: posicion?.top ?? 0, left: posicion?.left ?? 0, visibility: posicion ? "visible" : "hidden" }}
              className="fixed z-[60] min-w-44 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg"
            >
              {acciones.map((accion) => {
                const clase = `${CLASE_OPCION} ${accion.peligro ? "text-red-600 dark:text-red-400" : ""}`;
                if (accion.to && !accion.deshabilitada) {
                  return (
                    <Link key={accion.etiqueta} to={accion.to} role="menuitem" className={clase} onClick={() => cerrar()}>
                      {accion.etiqueta}
                    </Link>
                  );
                }
                return (
                  <button
                    key={accion.etiqueta}
                    type="button"
                    role="menuitem"
                    aria-disabled={accion.deshabilitada ? true : undefined}
                    className={clase}
                    onClick={() => {
                      if (accion.deshabilitada) return;
                      cerrar();
                      accion.onClick?.();
                    }}
                  >
                    {accion.etiqueta}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
