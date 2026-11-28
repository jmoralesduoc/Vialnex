import { useState } from "react";
import { aplicarTema, guardarTema, temaActual, type Tema } from "../../lib/tema";

const TRAZADOS: Record<Tema, string[]> = {
  // Luna: se muestra en el tema claro, para pasar al oscuro.
  claro: ["M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"],
  // Sol: se muestra en el tema oscuro, para volver al claro.
  oscuro: [
    "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
    "M12 2v2",
    "M12 20v2",
    "M4.9 4.9l1.4 1.4",
    "M17.7 17.7l1.4 1.4",
    "M2 12h2",
    "M20 12h2",
    "M4.9 19.1l1.4-1.4",
    "M17.7 6.3l1.4-1.4",
  ],
};

export function BotonTema() {
  const [tema, setTema] = useState<Tema>(() => temaActual());
  const destino: Tema = tema === "oscuro" ? "claro" : "oscuro";
  const etiqueta = destino === "oscuro" ? "Activar modo oscuro" : "Activar modo claro";

  function alternar() {
    aplicarTema(destino);
    guardarTema(destino);
    setTema(destino);
  }

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={etiqueta}
      title={etiqueta}
      className="inline-flex h-8 w-8 items-center justify-center border border-white/20 bg-white/5 text-white transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
    >
      <svg
        width={16}
        height={16}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {TRAZADOS[tema].map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </button>
  );
}

/** Para las pantallas sin barra superior (acceso y 404): el botón queda fijo en la esquina. */
export function BotonTemaFlotante() {
  return (
    <div className="fixed right-4 top-4 z-10 rounded bg-asfalto">
      <BotonTema />
    </div>
  );
}
