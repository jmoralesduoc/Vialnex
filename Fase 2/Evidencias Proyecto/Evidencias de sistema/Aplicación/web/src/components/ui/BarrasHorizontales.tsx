export interface FilaBarra {
  clave: string;
  etiqueta: string;
  valor: number;
  /** Valor que llena la barra; si falta, se usa el máximo de la serie. */
  tope?: number;
}

interface BarrasHorizontalesProps {
  filas: FilaBarra[];
  /** Texto del valor a la derecha de cada barra. */
  formatearValor?: (fila: FilaBarra) => string;
  vacioMensaje?: string;
}

function valorPorDefecto(fila: FilaBarra): string {
  return fila.tope ? `${fila.valor} / ${fila.tope}` : String(fila.valor);
}

/** Barras de un solo color, ancladas a la izquierda, con la etiqueta y el valor escritos en cada fila. */
export function BarrasHorizontales({
  filas,
  formatearValor = valorPorDefecto,
  vacioMensaje = "Sin datos para mostrar.",
}: BarrasHorizontalesProps) {
  if (filas.length === 0) return <p className="text-sm text-text-secondary">{vacioMensaje}</p>;

  const maximo = Math.max(...filas.map((fila) => fila.valor), 1);

  return (
    <ul className="flex flex-col gap-3">
      {filas.map((fila) => {
        const base = fila.tope ?? maximo;
        const porcentaje = base > 0 ? Math.min(100, (fila.valor / base) * 100) : 0;
        const texto = formatearValor(fila);
        return (
          <li
            key={fila.clave}
            title={`${fila.etiqueta}: ${texto}`}
            className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,15rem)_1fr_auto]"
          >
            <span className="truncate text-text-secondary">{fila.etiqueta}</span>
            <div className="h-4 rounded-r bg-bg">
              <div
                className="h-full rounded-r bg-primary"
                style={{ width: `${porcentaje}%`, minWidth: fila.valor > 0 ? "0.25rem" : 0 }}
              />
            </div>
            <span className="min-w-12 text-right font-medium tabular-nums text-ink">{texto}</span>
          </li>
        );
      })}
    </ul>
  );
}
