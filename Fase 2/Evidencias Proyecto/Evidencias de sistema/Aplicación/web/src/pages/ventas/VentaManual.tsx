import { useState } from "react";
import { Link } from "react-router-dom";
import type { NuevaVentaApi } from "../../api/ventas";
import { Button, Card, Input } from "../../components/ui";
import { buscarComuna } from "../../lib/comunas";
import { mensajeDeError } from "../../lib/erroresApi";
import { filaProductoVacia, productoDesdeFila, type FilaProducto } from "../../lib/productosFormulario";
import { crearVenta } from "../../services/ventas.service";
import type { ComunaZona, Venta } from "../../types";
import { ComboComuna } from "./ComboComuna";
import { EditorProductos } from "./EditorProductos";
import { LineasVenta } from "./LineasVenta";

interface Formulario {
  rutCliente: string;
  cliente: string;
  destinatario: string;
  direccion: string;
  comuna: string;
  fechaDespacho: string;
  telefono: string;
  ventanaDesde: string;
  ventanaHasta: string;
  folio: string;
}

const FORMULARIO_VACIO: Formulario = {
  rutCliente: "",
  cliente: "",
  destinatario: "",
  direccion: "",
  comuna: "",
  fechaDespacho: "",
  telefono: "",
  ventanaDesde: "",
  ventanaHasta: "",
  folio: "",
};

interface VentaManualProps {
  comunas: ComunaZona[];
  onCancelar: () => void;
}

/** Una venta a mano. Se manda sin precio; lo que se muestra después es lo que calculó la base. */
export function VentaManual({ comunas, onCancelar }: VentaManualProps) {
  const [formulario, setFormulario] = useState<Formulario>(FORMULARIO_VACIO);
  const [productos, setProductos] = useState<FilaProducto[]>(() => [filaProductoVacia()]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registrada, setRegistrada] = useState<Venta | null>(null);

  const cambiar = (campo: keyof Formulario) => (valor: string) => setFormulario((f) => ({ ...f, [campo]: valor }));

  async function registrar() {
    setError(null);
    const f = formulario;
    if (!f.destinatario.trim() || !f.direccion.trim() || !f.comuna.trim() || !f.fechaDespacho) {
      setError("Completa destinatario, dirección, comuna y fecha de despacho.");
      return;
    }
    const listos = productos.map(productoDesdeFila);
    if (listos.length === 0 || listos.some((p) => p === null)) {
      setError("Cada producto necesita descripción, cantidad y sus cuatro medidas.");
      return;
    }

    // Los opcionales vacíos no se mandan: la API los deja en null.
    const opcional = (clave: keyof NuevaVentaApi, valor: string) => (valor.trim() ? { [clave]: valor.trim() } : {});
    const cuerpo: NuevaVentaApi = {
      ...opcional("rut_cliente", f.rutCliente),
      ...opcional("cliente", f.cliente),
      ...opcional("telefono", f.telefono),
      ...opcional("ventana_desde", f.ventanaDesde),
      ...opcional("ventana_hasta", f.ventanaHasta),
      ...opcional("folio", f.folio),
      destinatario: f.destinatario.trim(),
      direccion: f.direccion.trim(),
      comuna: f.comuna.trim(),
      fecha_despacho: f.fechaDespacho,
      productos: listos.map((p) => ({
        descripcion: p!.descripcion,
        cantidad: p!.cantidad,
        largo_cm: p!.largoCm,
        ancho_cm: p!.anchoCm,
        alto_cm: p!.altoCm,
        peso_kg: p!.pesoKg,
      })),
    };

    setGuardando(true);
    try {
      setRegistrada(await crearVenta(cuerpo));
    } catch (e) {
      setError(
        mensajeDeError(
          e,
          {
            comuna: cuerpo.comuna,
            zona: buscarComuna(comunas, cuerpo.comuna)?.zonaNombre,
            productos: cuerpo.productos.map((p) => p.descripcion),
          },
          "No se pudo registrar la venta.",
        ),
      );
    } finally {
      setGuardando(false);
    }
  }

  if (registrada) {
    return (
      <Card titulo={`Venta #${registrada.id} registrada${formulario.folio ? ` · folio ${formulario.folio}` : ""}`}>
        <p className="mb-3 text-sm text-text-secondary">
          {registrada.cliente.nombre || formulario.destinatario} · {registrada.comuna} · {registrada.zona}
        </p>
        <LineasVenta venta={registrada} />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link to={`/ventas/${registrada.id}`}>
            <Button>Ver venta</Button>
          </Link>
          <Button
            variante="secundario"
            onClick={() => {
              setRegistrada(null);
              setFormulario(FORMULARIO_VACIO);
              setProductos([filaProductoVacia()]);
            }}
          >
            Registrar otra
          </Button>
          <Button variante="fantasma" onClick={onCancelar}>
            Volver a cargas
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <>
      <Card titulo="Cliente y destino">
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="RUT cliente" value={formulario.rutCliente} onChange={(e) => cambiar("rutCliente")(e.target.value)} />
          <Input label="Cliente" value={formulario.cliente} onChange={(e) => cambiar("cliente")(e.target.value)} />
          <Input
            label="Destinatario"
            requerido
            value={formulario.destinatario}
            onChange={(e) => cambiar("destinatario")(e.target.value)}
          />
          <Input label="Teléfono" value={formulario.telefono} onChange={(e) => cambiar("telefono")(e.target.value)} />
          <Input
            label="Dirección"
            requerido
            value={formulario.direccion}
            onChange={(e) => cambiar("direccion")(e.target.value)}
          />
          <ComboComuna comunas={comunas} valor={formulario.comuna} onCambio={cambiar("comuna")} requerido />
        </div>
      </Card>

      <Card titulo="Despacho">
        <div className="grid gap-4 md:grid-cols-2">
          <Input
            label="Fecha de despacho"
            type="date"
            requerido
            value={formulario.fechaDespacho}
            onChange={(e) => cambiar("fechaDespacho")(e.target.value)}
          />
          <Input label="Folio" value={formulario.folio} onChange={(e) => cambiar("folio")(e.target.value)} />
          <Input
            label="Ventana desde"
            type="time"
            value={formulario.ventanaDesde}
            onChange={(e) => cambiar("ventanaDesde")(e.target.value)}
          />
          <Input
            label="Ventana hasta"
            type="time"
            value={formulario.ventanaHasta}
            onChange={(e) => cambiar("ventanaHasta")(e.target.value)}
          />
        </div>
      </Card>

      <Card titulo="Productos">
        <EditorProductos filas={productos} onCambio={setProductos} />
        <p className="mt-3 text-xs text-text-secondary">
          El precio del despacho lo calcula la tarifa al registrar la venta y aparece en la confirmación.
        </p>
      </Card>

      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={registrar} cargando={guardando}>
          Registrar venta
        </Button>
        <Button variante="secundario" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Button>
      </div>
    </>
  );
}
