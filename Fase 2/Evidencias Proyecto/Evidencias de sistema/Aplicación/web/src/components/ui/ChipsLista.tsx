import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFlotante } from "./useFlotante";

export interface ItemChip {
  clave: string;
  texto: string;
  /** Se muestra con borde punteado y en gris: algo que existe pero no está en el catálogo conocido. */
  apagado?: boolean;
  titulo?: string;
}

interface ChipsListaProps {
  items: ItemChip[];
  /** Cuántos se ven antes de «+N». Si sobra solo uno, se muestran todos. */
  limite?: number;
  vacio?: string;
  /**
   * `en_linea`: «+N más» despliega el resto en el mismo lugar (tablas y fichas).
   * `flotante`: «+N» abre un panel sobre la página, para sitios con poco espacio como la barra superior.
   */
  despliegue?: "en_linea" | "flotante";
  alinear?: "inicio" | "fin";
  /** Qué se lista, para lectores de pantalla: «roles», «módulos». */
  nombreLista?: string;
  className?: string;
}

const CLASE_CHIP = "inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium";

function Chip({ item }: { item: ItemChip }) {
  return (
    <span
      title={item.titulo}
      className={`${CLASE_CHIP} ${
        item.apagado ? "border border-dashed border-border text-text-secondary" : "bg-border/60 text-ink"
      }`}
    >
      {item.texto}
    </span>
  );
}

export const itemsDeTexto = (textos: string[]): ItemChip[] => textos.map((texto) => ({ clave: texto, texto }));

/** Una lista corta de etiquetas con «+N» para el resto, en lugar de un texto largo separado por comas. */
export function ChipsLista({
  items,
  limite = 3,
  vacio = "—",
  despliegue = "en_linea",
  alinear = "inicio",
  nombreLista = "elementos",
  className = "",
}: ChipsListaProps) {
  const [expandido, setExpandido] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const disparadorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function cerrar(devolverFoco = false) {
    setAbierto(false);
    if (devolverFoco) disparadorRef.current?.focus();
  }
  const posicion = useFlotante(abierto, cerrar, disparadorRef, panelRef, alinear);

  if (items.length === 0) return <span className="text-text-secondary">{vacio}</span>;

  // Esconder uno solo detrás de «+1» no ahorra espacio: se muestra directamente.
  const hayExceso = items.length > limite + 1;
  const flotante = despliegue === "flotante";
  const visibles = hayExceso && (flotante || !expandido) ? items.slice(0, limite) : items;
  const resto = items.length - limite;

  const claseBoton = `${CLASE_CHIP} bg-primary/10 text-link transition-colors hover:bg-primary/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`;

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${alinear === "fin" ? "justify-end" : ""} ${className}`}>
      {visibles.map((item) => (
        <Chip key={item.clave} item={item} />
      ))}

      {hayExceso && !flotante ? (
        <button type="button" aria-expanded={expandido} onClick={() => setExpandido((valor) => !valor)} className={claseBoton}>
          {expandido ? "Ver menos" : `+${resto} más`}
        </button>
      ) : null}

      {hayExceso && flotante ? (
        <>
          <button
            ref={disparadorRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={abierto}
            aria-label={`Ver los ${items.length} ${nombreLista}`}
            onClick={() => (abierto ? cerrar() : setAbierto(true))}
            className={claseBoton}
          >
            +{resto}
          </button>
          {abierto
            ? createPortal(
                <div
                  ref={panelRef}
                  role="dialog"
                  aria-label={`Todos los ${nombreLista}`}
                  style={{ top: posicion?.top ?? 0, left: posicion?.left ?? 0, visibility: posicion ? "visible" : "hidden" }}
                  className="fixed z-[60] flex max-w-xs flex-wrap gap-1.5 rounded-lg border border-border bg-surface p-3 shadow-lg"
                >
                  {items.map((item) => (
                    <Chip key={item.clave} item={item} />
                  ))}
                </div>,
                document.body,
              )
            : null}
        </>
      ) : null}
    </div>
  );
}
