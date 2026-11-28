import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

export interface PosicionFlotante {
  top: number;
  left: number;
}

/**
 * Posiciona un panel flotante (`position: fixed`, dibujado en el <body>) pegado a su botón. Se abre debajo del botón,
 * o encima si abajo no cabe, y queda dentro de la pantalla. Mientras está abierto: sigue al botón si la página o una
 * tabla se desplazan y se cierra si el botón sale de la pantalla, con un clic fuera o con Escape.
 *
 * Devuelve la posición, o null mientras el panel todavía no se ubicó (hay que mantenerlo oculto hasta entonces).
 */
export function useFlotante(
  abierto: boolean,
  cerrar: (devolverFoco?: boolean) => void,
  disparadorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  alinear: "inicio" | "fin" = "fin",
): PosicionFlotante | null {
  const [posicion, setPosicion] = useState<PosicionFlotante | null>(null);

  // Devuelve null si el botón ya no se ve en pantalla.
  function calcular(): PosicionFlotante | null {
    if (!disparadorRef.current || !panelRef.current) return null;
    const boton = disparadorRef.current.getBoundingClientRect();
    const fueraDePantalla =
      boton.bottom < 0 || boton.top > window.innerHeight || boton.right < 0 || boton.left > window.innerWidth;
    if (fueraDePantalla) return null;

    const alto = panelRef.current.offsetHeight;
    const ancho = panelRef.current.offsetWidth;
    const margen = 8;
    const izquierda = alinear === "fin" ? boton.right - ancho : boton.left;
    const left = Math.max(margen, Math.min(izquierda, window.innerWidth - ancho - margen));
    const abajo = boton.bottom + 4;
    const cabeAbajo = abajo + alto <= window.innerHeight - margen;
    const top = cabeAbajo ? abajo : Math.max(margen, boton.top - alto - 4);
    return { top, left };
  }

  useLayoutEffect(() => {
    if (!abierto) {
      setPosicion(null);
      return;
    }
    const nueva = calcular();
    if (nueva) setPosicion(nueva);
    else cerrar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;

    function alHacerClic(evento: MouseEvent) {
      const objetivo = evento.target as Node;
      if (panelRef.current?.contains(objetivo) || disparadorRef.current?.contains(objetivo)) return;
      cerrar();
    }
    function alPulsarTecla(evento: KeyboardEvent) {
      if (evento.key === "Escape") cerrar(true);
    }
    function alDesplazar(evento: Event) {
      if (panelRef.current?.contains(evento.target as Node)) return;
      const nueva = calcular();
      if (nueva) setPosicion(nueva);
      else cerrar();
    }

    document.addEventListener("mousedown", alHacerClic);
    document.addEventListener("keydown", alPulsarTecla);
    window.addEventListener("resize", alDesplazar);
    window.addEventListener("scroll", alDesplazar, true);
    return () => {
      document.removeEventListener("mousedown", alHacerClic);
      document.removeEventListener("keydown", alPulsarTecla);
      window.removeEventListener("resize", alDesplazar);
      window.removeEventListener("scroll", alDesplazar, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  return posicion;
}
