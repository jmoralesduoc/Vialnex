import { useState } from "react";
import { Button, Card, Input } from "../../components/ui";
import { buscarComuna } from "../../lib/comunas";
import type { VentaImportada } from "../../lib/importarVenta";
import { filaDesdeProducto, productoDesdeFila, type FilaProducto } from "../../lib/productosFormulario";
import type { ComunaZona } from "../../types";
import { ComboComuna } from "./ComboComuna";
import { EditorProductos } from "./EditorProductos";

interface CorreccionVentaProps {
  venta: VentaImportada;
  /** Lo que dijo la API al rechazarla, para tenerlo a la vista mientras se corrige. */
  motivo?: string;
  comunas: ComunaZona[];
  onGuardar: (venta: VentaImportada) => void;
  onCancelar: () => void;
}

/** Corrige una venta del archivo antes de reenviarla. El folio no se cambia: es con lo que la API informa el resultado. */
export function CorreccionVenta({ venta, motivo, comunas, onGuardar, onCancelar }: CorreccionVentaProps) {
  const [datos, setDatos] = useState(venta);
  const [productos, setProductos] = useState<FilaProducto[]>(() => venta.productos.map(filaDesdeProducto));
  const [error, setError] = useState<string | null>(null);

  function guardar() {
    const listos = productos.map(productoDesdeFila);
    if (listos.some((p) => p === null)) {
      setError("Cada producto necesita descripción, cantidad y sus cuatro medidas.");
      return;
    }
    const comuna = datos.comuna.trim();
    onGuardar({
      ...datos,
      cliente: datos.cliente.trim(),
      rutCliente: datos.rutCliente.trim(),
      direccion: datos.direccion.trim(),
      comuna: buscarComuna(comunas, comuna)?.comuna ?? comuna,
      productos: listos as NonNullable<(typeof listos)[number]>[],
      avisos: comuna && !buscarComuna(comunas, comuna) ? [`La comuna "${comuna}" no está en el catálogo.`] : [],
      errores: [],
    });
  }

  return (
    <Card titulo={`Corregir venta ${venta.folio}`}>
      {motivo ? <p className="mb-4 text-sm text-red-600 dark:text-red-400">{motivo}</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Input label="Cliente" requerido value={datos.cliente} onChange={(e) => setDatos({ ...datos, cliente: e.target.value })} />
        <Input label="RUT cliente" value={datos.rutCliente} onChange={(e) => setDatos({ ...datos, rutCliente: e.target.value })} />
        <Input label="Dirección" requerido value={datos.direccion} onChange={(e) => setDatos({ ...datos, direccion: e.target.value })} />
        <ComboComuna comunas={comunas} valor={datos.comuna} onCambio={(comuna) => setDatos({ ...datos, comuna })} requerido />
        <Input
          label="Fecha de despacho"
          type="date"
          requerido
          value={datos.fechaDespacho}
          onChange={(e) => setDatos({ ...datos, fechaDespacho: e.target.value })}
        />
      </div>
      <div className="mt-4">
        <EditorProductos filas={productos} onCambio={setProductos} />
      </div>
      {error ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button onClick={guardar}>Guardar corrección</Button>
        <Button variante="secundario" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </Card>
  );
}
