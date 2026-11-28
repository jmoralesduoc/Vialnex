import { formatearCLP } from "../../lib/formato";
import type { Venta } from "../../types";

/** Líneas con el precio unitario y el neto tal como los devolvió la API. No se recalcula nada. */
export function LineasVenta({ venta }: { venta: Pick<Venta, "lineas" | "neto"> }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-bg">
            <tr>
              {["Producto", "Cant.", "Precio unitario"].map((encabezado) => (
                <th key={encabezado} className="px-3 py-2 text-left font-semibold text-text-secondary">
                  {encabezado}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-surface">
            {venta.lineas.map((linea) => (
              <tr key={linea.id}>
                <td className="px-3 py-2 text-ink">{linea.descripcion}</td>
                <td className="px-3 py-2 text-ink">{linea.cantidad}</td>
                <td className="px-3 py-2 text-ink">{formatearCLP(linea.precioUnitario)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
        <span className="text-ink">Neto</span>
        <span className="text-ink">{formatearCLP(venta.neto)}</span>
      </div>
    </div>
  );
}
