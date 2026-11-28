import type { Key, ReactNode } from "react";

export interface ColumnaTabla<T> {
  encabezado: string;
  render: (fila: T) => ReactNode;
  className?: string;
}

interface TableProps<T> {
  columnas: ColumnaTabla<T>[];
  filas: T[];
  obtenerLlave: (fila: T) => Key;
  vacioMensaje?: string;
}

export function Table<T>({
  columnas,
  filas,
  obtenerLlave,
  vacioMensaje = "Sin datos para mostrar.",
}: TableProps<T>) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="min-w-full divide-y divide-border text-sm">
        <thead className="bg-bg">
          <tr>
            {columnas.map((columna) => (
              <th
                key={columna.encabezado}
                className="px-4 py-3 text-left font-semibold text-text-secondary"
              >
                {columna.encabezado}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-surface">
          {filas.length === 0 ? (
            <tr>
              <td
                colSpan={columnas.length}
                className="px-4 py-6 text-center text-text-secondary"
              >
                {vacioMensaje}
              </td>
            </tr>
          ) : (
            filas.map((fila) => (
              <tr key={obtenerLlave(fila)} data-resaltar={String(obtenerLlave(fila))} className="hover:bg-bg/60">
                {columnas.map((columna) => (
                  <td key={columna.encabezado} className={`px-4 py-3 text-ink ${columna.className ?? ""}`}>
                    {columna.render(fila)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
