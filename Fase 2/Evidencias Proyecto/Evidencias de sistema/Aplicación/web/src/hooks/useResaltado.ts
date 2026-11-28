import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/** Cuánto espera a que aparezca la fila (la pantalla de destino carga sus datos al abrirse). */
const MS_ESPERA_FILA = 8000;

/**
 * Cuando se llega a una pantalla desde un aviso con `estado: { resaltar: clave }`, marca en celeste, unos segundos,
 * el elemento que lleve `data-resaltar="clave"` (las filas de `Table` lo traen con su llave), para que se vea cuál es.
 */
export function useResaltado() {
  const location = useLocation();
  const navigate = useNavigate();
  const clave = (location.state as { resaltar?: string } | null)?.resaltar;

  useEffect(() => {
    if (!clave) return;

    const buscar = () => document.querySelector<HTMLElement>(`[data-resaltar="${CSS.escape(clave)}"]`);
    let observador: MutationObserver | undefined;
    let limite: number | undefined;

    const resaltar = (elemento: HTMLElement) => {
      // Se quita antes de ponerla para que la animación se repita si se vuelve a hacer clic en el mismo aviso.
      elemento.classList.remove("resaltado-aviso");
      void elemento.offsetWidth;
      elemento.classList.add("resaltado-aviso");
      elemento.addEventListener("animationend", () => elemento.classList.remove("resaltado-aviso"), { once: true });
      elemento.scrollIntoView({ block: "center", behavior: "smooth" });
    };

    // Se gasta el pedido para que recargar la página no vuelva a marcar la fila.
    const gastarPedido = () => {
      const { resaltar: _, ...resto } = (location.state ?? {}) as Record<string, unknown>;
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: Object.keys(resto).length > 0 ? resto : null,
      });
    };

    const inicial = buscar();
    if (inicial) {
      resaltar(inicial);
      gastarPedido();
    } else {
      observador = new MutationObserver(() => {
        const encontrada = buscar();
        if (!encontrada) return;
        observador?.disconnect();
        window.clearTimeout(limite);
        resaltar(encontrada);
        gastarPedido();
      });
      observador.observe(document.body, { childList: true, subtree: true });
      limite = window.setTimeout(() => observador?.disconnect(), MS_ESPERA_FILA);
    }

    return () => {
      observador?.disconnect();
      window.clearTimeout(limite);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo debe reaccionar a un pedido nuevo
  }, [clave]);
}
