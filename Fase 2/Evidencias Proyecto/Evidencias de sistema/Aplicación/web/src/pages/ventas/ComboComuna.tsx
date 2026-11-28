import { useId, useState } from "react";
import { buscarComuna, claveComuna } from "../../lib/comunas";
import type { ComunaZona } from "../../types";

const SUGERENCIAS_VISIBLES = 8;

interface ComboComunaProps {
  comunas: ComunaZona[];
  valor: string;
  onCambio: (valor: string) => void;
  requerido?: boolean;
}

/**
 * Campo de comuna con buscador. Compara contra `clave` (la normalización de la base) y muestra `nombre`.
 * Se puede escribir una comuna que no esté en el catálogo: solo se avisa, porque quien la rechaza es la API.
 */
export function ComboComuna({ comunas, valor, onCambio, requerido }: ComboComunaProps) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);

  const buscado = claveComuna(valor);
  const sugerencias = (buscado ? comunas.filter((c) => c.clave.includes(buscado)) : comunas).slice(0, SUGERENCIAS_VISIBLES);
  const reconocida = valor.trim() ? buscarComuna(comunas, valor) : undefined;

  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        Comuna
        {requerido ? <span className="ml-0.5 text-red-600 dark:text-red-400">*</span> : null}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={`${id}-lista`}
        autoComplete="off"
        value={valor}
        onChange={(e) => {
          onCambio(e.target.value);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)}
        onBlur={() => {
          setAbierto(false);
          // Si lo escrito coincide con una comuna, se deja su nombre tal como lo tiene el catálogo.
          if (reconocida && reconocida.comuna !== valor) onCambio(reconocida.comuna);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setAbierto(false);
        }}
        className="rounded-lg border border-border px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
      />
      {abierto && sugerencias.length > 0 ? (
        <ul
          id={`${id}-lista`}
          role="listbox"
          className="absolute top-full z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-surface py-1 shadow-lg"
        >
          {sugerencias.map((c) => (
            <li key={c.clave} role="option" aria-selected={c.clave === reconocida?.clave}>
              <button
                type="button"
                // mousedown en vez de click: el blur del campo cerraría la lista antes del click.
                onMouseDown={(e) => {
                  e.preventDefault();
                  onCambio(c.comuna);
                  setAbierto(false);
                }}
                className="flex w-full justify-between gap-3 px-3 py-1.5 text-left text-sm text-ink hover:bg-bg"
              >
                <span>{c.comuna}</span>
                <span className="text-xs text-text-secondary">{c.zonaNombre}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {reconocida ? (
        <span className="text-xs text-text-secondary">Zona {reconocida.zonaNombre}</span>
      ) : valor.trim() ? (
        <span className="text-xs text-amber-700 dark:text-amber-300">
          «{valor.trim()}» no está en el catálogo de comunas; la API puede rechazar la venta.
        </span>
      ) : null}
    </div>
  );
}
