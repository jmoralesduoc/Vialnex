import type { ReactNode } from "react";

interface ModalProps {
  abierto: boolean;
  titulo: string;
  onCerrar: () => void;
  children: ReactNode;
  /** Línea gris bajo el título, por ejemplo el resumen de lo que se va a modificar. */
  subtitulo?: string;
  /** Recuadro a la izquierda del título; quien lo pasa define su tamaño y color. */
  icono?: ReactNode;
  /** Botones al pie, separados del contenido por una línea. */
  pie?: ReactNode;
}

export function Modal({ abierto, titulo, onCerrar, children, subtitulo, icono, pie }: ModalProps) {
  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-xl bg-surface p-6 shadow-lg"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {icono}
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">{titulo}</h2>
              {subtitulo ? <p className="mt-0.5 text-sm text-text-secondary">{subtitulo}</p> : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="rounded-md px-2 py-1 text-text-secondary hover:bg-bg"
          >
            ✕
          </button>
        </div>
        {children}
        {pie ? <div className="-mx-6 mt-5 flex justify-end gap-2 border-t border-border px-6 pt-4">{pie}</div> : null}
      </div>
    </div>
  );
}
