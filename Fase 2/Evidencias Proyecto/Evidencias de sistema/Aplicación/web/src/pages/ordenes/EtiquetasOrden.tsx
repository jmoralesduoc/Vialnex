import { Button } from "../../components/ui";
import { svgEan13 } from "../../lib/codigoBarras";

export interface Etiqueta {
  codigoBarras: string;
  descripcion: string;
  bultos?: number;
}

interface EtiquetasOrdenProps {
  codigoOrden: string;
  guia?: string | null;
  etiquetas: Etiqueta[];
}

const escapar = (texto: string) =>
  texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Abre una ventana solo con las etiquetas y lanza la impresión: así no sale el menú ni el resto de la página. */
function imprimir({ codigoOrden, guia, etiquetas }: EtiquetasOrdenProps) {
  const ventana = window.open("", "_blank", "width=800,height=900");
  if (!ventana) return false;
  const tarjetas = etiquetas
    .map(
      (e) => `<div class="etiqueta">
        <p class="orden">${escapar(codigoOrden)}${guia ? ` · ${escapar(guia)}` : ""}</p>
        <p class="producto">${escapar(e.descripcion)}${e.bultos ? ` · ${e.bultos} bulto(s)` : ""}</p>
        ${svgEan13(e.codigoBarras) ?? `<p class="texto">${escapar(e.codigoBarras)}</p>`}
      </div>`,
    )
    .join("");
  ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas ${escapar(codigoOrden)}</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 12px; color: #000; background: #fff; }
      .grilla { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
      .etiqueta { border: 1px dashed #999; padding: 8px; break-inside: avoid; text-align: center; }
      .orden { font-weight: 700; margin: 0 0 2px; }
      .producto { margin: 0 0 6px; font-size: 13px; }
      .texto { font-family: monospace; font-size: 18px; }
      svg { max-width: 100%; height: auto; }
    </style></head><body><div class="grilla">${tarjetas}</div></body></html>`);
  ventana.document.close();
  ventana.focus();
  ventana.print();
  return true;
}

/** Las etiquetas de la orden: son las que escanea bodega. Sin ellas la orden no se puede cargar. */
export function EtiquetasOrden(props: EtiquetasOrdenProps) {
  const { etiquetas } = props;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {etiquetas.map((e) => {
          const svg = svgEan13(e.codigoBarras);
          return (
            <div key={e.codigoBarras} className="rounded-lg border border-border bg-white p-3 text-center text-black">
              <p className="text-sm font-medium">
                {e.descripcion}
                {e.bultos ? ` · ${e.bultos} bulto(s)` : ""}
              </p>
              {svg ? (
                // El SVG solo tiene dígitos validados y atributos fijos (ver svgEan13).
                <div className="mt-2 flex justify-center [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
              ) : (
                <p className="mt-2 font-mono text-lg">{e.codigoBarras}</p>
              )}
            </div>
          );
        })}
      </div>
      <div>
        <Button
          variante="secundario"
          onClick={() => {
            if (!imprimir(props)) alert("El navegador bloqueó la ventana de impresión. Permite ventanas emergentes para este sitio.");
          }}
          disabled={etiquetas.length === 0}
        >
          Imprimir etiquetas
        </Button>
      </div>
    </div>
  );
}
