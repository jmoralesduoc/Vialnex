export interface OpcionResumen<T extends string> {
  valor: T;
  etiqueta: string;
  cuantos: number;
  /** El número se pinta de naranja cuando hay algo que atender. */
  alerta?: boolean;
}

interface FiltrosResumenProps<T extends string> {
  opciones: OpcionResumen<T>[];
  valor: T;
  /** Lo que vale «sin filtro»: al volver a pulsar la opción activa se regresa a él. */
  valorTodos: T;
  onCambiar: (valor: T) => void;
  nombre: string;
}

/** Contadores que a la vez son el filtro: cada uno muestra cuántos hay y, al pulsarlo, deja solo esos. */
export function FiltrosResumen<T extends string>({ opciones, valor, valorTodos, onCambiar, nombre }: FiltrosResumenProps<T>) {
  return (
    <div className="flex flex-wrap gap-3" role="group" aria-label={nombre}>
      {opciones.map((opcion) => {
        const activa = valor === opcion.valor;
        return (
          <button
            key={opcion.valor || "todos"}
            type="button"
            aria-pressed={activa}
            onClick={() => onCambiar(activa ? valorTodos : opcion.valor)}
            className={`min-w-28 rounded-lg border px-4 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta ${
              activa ? "border-ruta bg-ruta/10" : "border-border bg-surface hover:bg-bg"
            }`}
          >
            <span
              className={`block font-display text-2xl font-bold leading-none tabular-nums ${
                opcion.alerta && opcion.cuantos > 0 ? "text-urgente" : "text-ink"
              }`}
            >
              {opcion.cuantos}
            </span>
            <span className="mt-1 block text-xs text-text-secondary">{opcion.etiqueta}</span>
          </button>
        );
      })}
    </div>
  );
}
