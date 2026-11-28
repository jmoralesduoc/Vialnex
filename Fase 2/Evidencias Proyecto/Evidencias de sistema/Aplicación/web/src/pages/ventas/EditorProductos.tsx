import { Button } from "../../components/ui";
import { CAMPOS_NUMERICOS, filaProductoVacia, type FilaProducto } from "../../lib/productosFormulario";

interface EditorProductosProps {
  filas: FilaProducto[];
  onCambio: (filas: FilaProducto[]) => void;
}

/** Productos de la venta con sus cuatro medidas. Sin precio ni tramo: los pone la base al registrarla. */
export function EditorProductos({ filas, onCambio }: EditorProductosProps) {
  function actualizar(id: string, cambios: Partial<FilaProducto>) {
    onCambio(filas.map((f) => (f.id === id ? { ...f, ...cambios } : f)));
  }

  return (
    <div className="flex flex-col gap-3">
      {filas.length === 0 ? (
        <p className="text-sm text-text-secondary">Aún no has agregado productos.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-bg">
              <tr>
                {["Producto", ...CAMPOS_NUMERICOS.map(([, etiqueta]) => etiqueta), ""].map((encabezado) => (
                  <th key={encabezado} className="px-3 py-2 text-left font-semibold text-text-secondary">
                    {encabezado}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-surface">
              {filas.map((fila) => (
                <tr key={fila.id}>
                  <td className="px-3 py-2">
                    <input
                      aria-label="Producto"
                      value={fila.descripcion}
                      onChange={(e) => actualizar(fila.id, { descripcion: e.target.value })}
                      className="w-56 rounded-md border border-border px-2 py-1 text-sm text-ink"
                    />
                  </td>
                  {CAMPOS_NUMERICOS.map(([campo, etiqueta]) => (
                    <td key={campo} className="px-3 py-2">
                      <input
                        aria-label={etiqueta}
                        type="number"
                        min={campo === "cantidad" ? 1 : 0}
                        step={campo === "cantidad" ? 1 : "any"}
                        value={fila[campo]}
                        onChange={(e) => actualizar(fila.id, { [campo]: e.target.value })}
                        className="w-20 rounded-md border border-border px-2 py-1 text-sm text-ink"
                      />
                    </td>
                  ))}
                  <td className="px-3 py-2">
                    <Button variante="fantasma" onClick={() => onCambio(filas.filter((f) => f.id !== fila.id))}>
                      Quitar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div>
        <Button variante="secundario" onClick={() => onCambio([...filas, filaProductoVacia()])}>
          Agregar producto
        </Button>
      </div>
    </div>
  );
}
