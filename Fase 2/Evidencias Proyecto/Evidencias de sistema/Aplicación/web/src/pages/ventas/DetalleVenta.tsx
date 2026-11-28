import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, Card, StatusChip } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { mensajeDeError } from "../../lib/erroresApi";
import { etiquetaEstadoVenta, tonoEstadoVenta } from "../../lib/estados";
import { formatearFecha } from "../../lib/formato";
import { generarOrden as generarOrdenApi } from "../../services/ordenes.service";
import { obtenerVenta } from "../../services/ventas.service";
import type { OrdenCreada, Venta } from "../../types";
import { EtiquetasOrden } from "../ordenes/EtiquetasOrden";
import { LineasVenta } from "./LineasVenta";

export function DetalleVenta() {
  const { id } = useParams<{ id: string }>();
  const { sesion } = useAuth();
  const [venta, setVenta] = useState<Venta | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState(false);
  const [orden, setOrden] = useState<OrdenCreada | null>(null);

  // Comodidad visual: quien no tiene el módulo de órdenes no ve el botón. Quien bloquea de verdad es la API (403).
  const puedeGenerarOrden = sesion?.usuario.modulos.includes("ordenes") ?? false;

  useEffect(() => {
    if (!id) return;
    obtenerVenta(Number(id))
      .then(setVenta)
      .catch((e) => setError(mensajeDeError(e, {}, "No se pudo cargar la venta.")))
      .finally(() => setCargando(false));
  }, [id]);

  async function generarOrden() {
    if (!venta) return;
    setError(null);
    setGenerando(true);
    try {
      setOrden(await generarOrdenApi(venta.id));
      setVenta({ ...venta, estado: "confirmada" });
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudo generar la orden."));
    } finally {
      setGenerando(false);
    }
  }

  if (cargando) return <p className="text-sm text-text-secondary">Cargando...</p>;

  if (!venta) {
    return (
      <Card className="max-w-md">
        <p className="text-sm text-red-600 dark:text-red-400">{error ?? "Venta no encontrada."}</p>
        <Link to="/ventas" className="mt-2 inline-block text-sm text-link">
          Volver al listado
        </Link>
      </Card>
    );
  }

  const datos: [string, string | null][] = [
    ["Cliente", [venta.cliente.nombre, venta.cliente.rut].filter(Boolean).join(" · ") || null],
    ["Destinatario", venta.destinatario],
    ["Teléfono", venta.telefono],
    ["Dirección", venta.direccion],
    ["Comuna", [venta.comuna, venta.zona].filter(Boolean).join(" · ")],
    ["Fecha de despacho", venta.fechaDespacho ? formatearFecha(venta.fechaDespacho) : null],
    ["Ventana", venta.ventanaDesde && venta.ventanaHasta ? `${venta.ventanaDesde} a ${venta.ventanaHasta}` : null],
    ["Observaciones", venta.observaciones],
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Venta #{venta.id}</h1>
        </div>
        <div className="flex items-center gap-3">
          <StatusChip texto={etiquetaEstadoVenta(venta.estado)} tono={tonoEstadoVenta(venta.estado)} />
          {puedeGenerarOrden && venta.estado === "registrada" ? (
            <Button onClick={generarOrden} cargando={generando}>
              Generar orden de transporte
            </Button>
          ) : null}
        </div>
      </div>

      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      {orden ? (
        <Card titulo={`Orden ${orden.codigo} generada`}>
          <p className="mb-3 text-sm text-text-secondary">
            {orden.guia ? `Guía ${orden.guia} · ` : ""}
            {orden.posiciones} {orden.posiciones === 1 ? "posición" : "posiciones"}. Imprime las etiquetas: son las que
            escanea bodega.{" "}
            <Link to={`/ordenes/${orden.id}`} className="font-medium text-link">
              Ver la orden
            </Link>
          </p>
          <EtiquetasOrden codigoOrden={orden.codigo} guia={orden.guia} etiquetas={orden.codigos} />
        </Card>
      ) : null}

      <Card titulo="Cliente y destino">
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          {datos
            .filter(([, valor]) => valor)
            .map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt className="text-text-secondary">{etiqueta}</dt>
                <dd className="text-ink">{valor}</dd>
              </div>
            ))}
        </dl>
      </Card>

      <Card titulo="Productos y precio">
        <LineasVenta venta={venta} />
        <p className="mt-2 text-xs text-text-secondary">Precio calculado por la tarifa al registrar la venta.</p>
      </Card>
    </div>
  );
}
