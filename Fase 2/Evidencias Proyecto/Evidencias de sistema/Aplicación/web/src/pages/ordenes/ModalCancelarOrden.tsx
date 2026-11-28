import { useState } from "react";
import { Button, Input, Modal } from "../../components/ui";
import { motivoCancelacionValido } from "../../lib/cancelacionOrden";
import { mensajeDeError } from "../../lib/erroresApi";
import { cancelarOrden } from "../../services/ordenes.service";
import type { DetalleOrden } from "../../types";

interface Props {
  /** La orden que se va a cancelar; `null` mantiene el modal cerrado. */
  orden: { id: number; codigo: string } | null;
  onCerrar: () => void;
  /** Se llama después de que la API la canceló, con el detalle ya cancelado que devuelve. */
  onCancelada: (detalle: DetalleOrden) => void;
}

/**
 * Pide el motivo y cancela la orden (no se borra: queda `cancelada` para saber qué pasó). Una sola llamada, sin
 * reintentos. Si la API rechaza, el motivo se muestra aquí mismo y el modal sigue abierto.
 */
export function ModalCancelarOrden({ orden, onCerrar, onCancelada }: Props) {
  const [motivo, setMotivo] = useState("");
  const [cancelando, setCancelando] = useState(false);
  const [error, setError] = useState("");

  function cerrar() {
    if (cancelando) return;
    setMotivo("");
    setError("");
    onCerrar();
  }

  async function confirmar() {
    if (!orden || !motivoCancelacionValido(motivo)) return;
    setError("");
    setCancelando(true);
    try {
      const detalle = await cancelarOrden(orden.id, motivo);
      setMotivo("");
      onCancelada(detalle);
    } catch (e) {
      setError(
        mensajeDeError(e, { sinPermiso: "Solo despacho o administración puede cancelar órdenes." }, "No se pudo cancelar la orden."),
      );
    } finally {
      setCancelando(false);
    }
  }

  return (
    <Modal
      abierto={orden !== null}
      titulo={`Cancelar la orden ${orden?.codigo ?? ""}`}
      onCerrar={cerrar}
      pie={
        <>
          <Button variante="secundario" disabled={cancelando} onClick={cerrar}>
            Volver
          </Button>
          <Button disabled={cancelando || !motivoCancelacionValido(motivo)} onClick={confirmar}>
            {cancelando ? "Cancelando..." : "Cancelar orden"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm text-ink">
        <p>
          La orden no se borra: queda como <strong>cancelada</strong> con el motivo, para que se sepa qué pasó.
        </p>
        <p>La venta vuelve a quedar disponible para generar una orden nueva.</p>
        <Input
          label="Motivo de la cancelación"
          requerido
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          maxLength={300}
        />
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      </div>
    </Modal>
  );
}
