import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { urlDelServidor } from "../../api/cliente";
import { Button, Card, Modal, Select, StatusChip } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { estaEnBodega, opcionesDeAsignacion } from "../../lib/bodega";
import { ofrecerCancelacion } from "../../lib/cancelacionOrden";
import { mensajeDeError } from "../../lib/erroresApi";
import { etiquetaEstadoOrden, etiquetaEstadoPosicion, tonoEstadoOrden, tonoEstadoPosicion } from "../../lib/estados";
import { formatearFecha, formatearFechaHora } from "../../lib/formato";
import { accionReposicion, codigoReposicion, errorReposicion, posicionesExcluidas } from "../../lib/reposicion";
import { listarBodegueros } from "../../services/bodegueros.service";
import { asignarBodeguero, eventosOrden, generarReposicion, obtenerOrden } from "../../services/ordenes.service";
import type { Bodeguero, DetalleOrden as Detalle, EventoCarga } from "../../types";
import { EtiquetasOrden } from "./EtiquetasOrden";
import { ModalCancelarOrden } from "./ModalCancelarOrden";

export function DetalleOrden() {
  const { id } = useParams<{ id: string }>();
  const [orden, setOrden] = useState<Detalle | null>(null);
  const [eventos, setEventos] = useState<EventoCarga[]>([]);
  const [errorEventos, setErrorEventos] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bodegueros, setBodegueros] = useState<Bodeguero[]>([]);
  const [asignando, setAsignando] = useState(false);
  const { sesion } = useAuth();
  const navigate = useNavigate();
  const [confirmandoReposicion, setConfirmandoReposicion] = useState(false);
  const [generandoReposicion, setGenerandoReposicion] = useState(false);
  const [confirmandoCancelacion, setConfirmandoCancelacion] = useState(false);
  // `origen` ata el aviso a la orden que lo generó: al navegar a otra (por ejemplo con «Ver orden») no la sigue.
  const [avisoReposicion, setAvisoReposicion] = useState<{
    origen: number;
    id: number;
    codigo: string;
    posiciones: number;
  } | null>(null);

  const cargar = useCallback(async () => {
    if (!id) return;
    try {
      const detalle = await obtenerOrden(id);
      setOrden(detalle);
      eventosOrden(detalle.id)
        .then((lista) => {
          setEventos(lista);
          setErrorEventos(null);
        })
        .catch((e: unknown) => setErrorEventos(mensajeDeError(e, {}, "No se pudo cargar la bitácora.")));
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudo cargar la orden."));
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    listarBodegueros()
      .then(setBodegueros)
      .catch((e: unknown) => setError(`No se pudo cargar la lista de bodegueros: ${mensajeDeError(e)}`));
  }, []);

  async function manejarAsignarBodeguero(usuarioId: string) {
    if (!orden) return;
    setError(null);
    setAsignando(true);
    try {
      await asignarBodeguero(orden.id, usuarioId || null);
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudo asignar el bodeguero."));
    } finally {
      setAsignando(false);
      await cargar();
    }
  }

  /**
   * Una sola llamada. Tras un error no se reintenta: cada intento que llega a la base es un intento real de crear una
   * orden. No se recarga la lista ni se navega: quien mira esta orden decide si va a la nueva.
   */
  async function manejarGenerarReposicion() {
    if (!orden) return;
    setError(null);
    setGenerandoReposicion(true);
    try {
      const nueva = await generarReposicion(orden.id);
      setOrden((actual) => (actual ? { ...actual, reposicion: { id: nueva.id, codigo: nueva.codigo } } : actual));
      setAvisoReposicion({ origen: orden.id, id: nueva.id, codigo: nueva.codigo, posiciones: nueva.posiciones.length });
    } catch (e) {
      const { mensaje, accion } = errorReposicion(e);
      if (accion === "volver") {
        navigate("/ordenes", { state: { aviso: mensaje } });
        return;
      }
      setError(mensaje);
      // Otra persona la generó mientras tanto: el detalle trae el enlace.
      if (accion === "recargar") await cargar();
    } finally {
      setGenerandoReposicion(false);
      setConfirmandoReposicion(false);
    }
  }

  if (cargando) return <p className="text-sm text-text-secondary">Cargando...</p>;

  if (!orden) {
    return (
      <Card className="max-w-md">
        <p className="text-sm text-red-600 dark:text-red-400">{error ?? "Orden no encontrada."}</p>
        <Link to="/ordenes" className="mt-2 inline-block text-sm text-link">
          Volver al listado
        </Link>
      </Card>
    );
  }

  const opcionesBodeguero =
    orden.asignadaA && !bodegueros.some((b) => b.id === orden.asignadaA!.id)
      ? [...bodegueros, { id: orden.asignadaA.id, nombre: orden.asignadaA.nombre, activo: true }]
      : bodegueros;

  const reposicion = accionReposicion(orden, sesion?.usuario.roles ?? []);
  const excluidas = posicionesExcluidas(orden.posiciones);
  const puedeCancelarOrden = ofrecerCancelacion(orden, sesion?.usuario.roles ?? []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Orden {orden.codigo}</h1>
          <p className="text-sm text-text-secondary">
            Creada el {formatearFechaHora(orden.creadaEn)}
            {orden.ordenOrigenCodigo ? ` · reposición de ${orden.ordenOrigenCodigo}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {reposicion === "enlace" && orden.reposicion ? (
            <span className="text-sm text-text-secondary">
              Reposición:{" "}
              <Link to={`/ordenes/${orden.reposicion.id}`} className="font-medium text-link">
                {orden.reposicion.codigo}
              </Link>
            </span>
          ) : null}
          {reposicion === "boton" ? (
            <Button variante="secundario" onClick={() => setConfirmandoReposicion(true)}>
              Generar reposición
            </Button>
          ) : null}
          {puedeCancelarOrden ? (
            <Button variante="secundario" onClick={() => setConfirmandoCancelacion(true)}>
              Cancelar orden
            </Button>
          ) : null}
          <StatusChip texto={etiquetaEstadoOrden(orden.estado)} tono={tonoEstadoOrden(orden.estado)} />
        </div>
      </div>

      {avisoReposicion && avisoReposicion.origen === orden.id ? (
        <p
          role="status"
          className="rounded-lg border border-green-600/30 bg-green-600/10 px-3 py-2 text-sm text-green-700 dark:text-green-400"
        >
          Reposición {avisoReposicion.codigo} creada con {avisoReposicion.posiciones}{" "}
          {avisoReposicion.posiciones === 1 ? "posición" : "posiciones"}.{" "}
          <Link to={`/ordenes/${avisoReposicion.id}`} className="font-medium text-link">
            Ver orden
          </Link>
        </p>
      ) : null}

      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      <ModalCancelarOrden
        orden={confirmandoCancelacion ? { id: orden.id, codigo: orden.codigo } : null}
        onCerrar={() => setConfirmandoCancelacion(false)}
        onCancelada={(detalle) => {
          setConfirmandoCancelacion(false);
          // La API responde el detalle ya cancelado: no hace falta volver a pedirlo.
          setOrden(detalle);
        }}
      />

      {orden.cancelacion ? (
        <Card titulo="Cancelación">
          <dl className="grid gap-3 text-sm md:grid-cols-2">
            <div className="md:col-span-2">
              <dt className="text-text-secondary">Motivo</dt>
              <dd className="text-ink">{orden.cancelacion.motivo ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Cancelada por</dt>
              <dd className="text-ink">{orden.cancelacion.por ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Fecha</dt>
              <dd className="text-ink">{formatearFechaHora(orden.cancelacion.en)}</dd>
            </div>
          </dl>
        </Card>
      ) : null}

      <Modal
        abierto={confirmandoReposicion}
        titulo={`Generar la reposición de ${orden.codigo}`}
        onCerrar={() => {
          if (!generandoReposicion) setConfirmandoReposicion(false);
        }}
        pie={
          <>
            <Button
              variante="secundario"
              disabled={generandoReposicion}
              onClick={() => setConfirmandoReposicion(false)}
            >
              Cancelar
            </Button>
            <Button disabled={generandoReposicion} onClick={manejarGenerarReposicion}>
              {generandoReposicion ? "Generando..." : "Generar reposición"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm text-ink">
          <p>
            Se creará la orden <strong>{codigoReposicion(orden.codigo)}</strong> con{" "}
            {excluidas.length === 1 ? "la posición que quedó fuera" : `las ${excluidas.length} posiciones que quedaron fuera`}:
          </p>
          <ul className="flex flex-col gap-1">
            {excluidas.map((p) => (
              <li key={p.id}>
                · {p.descripcion} — {etiquetaEstadoPosicion(p.estado).toLowerCase()}
              </li>
            ))}
          </ul>
          <p className="text-text-secondary">
            Queda en bodega, lista para volver a prepararse. Esta acción no se puede deshacer: una orden genera una sola
            reposición.
          </p>
        </div>
      </Modal>

      <Card titulo="Carga">
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          <div>
            <dt className="text-text-secondary">Avance</dt>
            <dd className="text-ink">
              {orden.avance.cargadas} de {orden.avance.posiciones} posiciones ({orden.avance.porcentaje} %) ·{" "}
              {orden.avance.bultosCargados} de {orden.avance.bultos} bultos
              {orden.avance.excluidas > 0 ? ` · ${orden.avance.excluidas} con incidencia` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">Camión</dt>
            <dd className="text-ink">{orden.vehiculoCarga?.patente ?? "Sin elegir"}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">Ruta</dt>
            <dd className="text-ink">{orden.rutaCodigo ?? "Sin ruta"}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">Bodeguero</dt>
            <dd className="text-ink">
              {estaEnBodega(orden) ? (
                <Select
                  label="Bodeguero asignado"
                  value={orden.asignadaA?.id ?? ""}
                  disabled={asignando}
                  onChange={(e) => manejarAsignarBodeguero(e.target.value)}
                  opciones={[
                    { valor: "", etiqueta: "Sin asignar" },
                    ...opcionesDeAsignacion(opcionesBodeguero, orden.asignadaA?.id ?? null),
                  ]}
                />
              ) : (
                (orden.asignadaA?.nombre ?? "—")
              )}
            </dd>
          </div>
        </dl>
      </Card>

      <Card titulo={orden.guias.length === 1 ? "Destino" : `Destinos (${orden.guias.length} guías)`}>
        <div className="flex flex-col gap-4">
          {orden.guias.map((g) => (
            <dl key={g.id} className="grid gap-3 text-sm md:grid-cols-2">
              <div>
                <dt className="text-text-secondary">Guía</dt>
                <dd className="text-ink">
                  {g.numero} · venta{" "}
                  <Link to={`/ventas/${g.ventaId}`} className="text-link">
                    #{g.ventaId}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Cliente</dt>
                <dd className="text-ink">{[g.cliente, g.destinatario].filter(Boolean).join(" · ")}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Dirección</dt>
                <dd className="text-ink">{[g.direccion, g.comuna, g.zona].filter(Boolean).join(", ")}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Despacho</dt>
                <dd className="text-ink">
                  {g.fechaDespacho ? formatearFecha(g.fechaDespacho) : "—"}
                  {g.ventanaDesde && g.ventanaHasta ? ` · ${g.ventanaDesde} a ${g.ventanaHasta}` : ""}
                  {g.telefono ? ` · ${g.telefono}` : ""}
                </dd>
              </div>
            </dl>
          ))}
        </div>
      </Card>

      <Card titulo={`Posiciones (${orden.posiciones.length})`}>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-bg">
              <tr>
                {["Producto", "Bultos", "Código de barras", "Estado", "Marcada"].map((encabezado) => (
                  <th key={encabezado} className="px-3 py-2 text-left font-semibold text-text-secondary">
                    {encabezado}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-surface">
              {orden.posiciones.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2 text-ink">{p.descripcion}</td>
                  <td className="px-3 py-2 text-ink">{p.cantidadBultos}</td>
                  <td className="px-3 py-2 font-mono text-ink">{p.codigoBarras}</td>
                  <td className="px-3 py-2">
                    <StatusChip texto={etiquetaEstadoPosicion(p.estado)} tono={tonoEstadoPosicion(p.estado)} />
                  </td>
                  <td className="px-3 py-2 text-xs text-text-secondary">
                    {p.marcadaEn ? `${formatearFechaHora(p.marcadaEn)}${p.marcadaPor ? ` · ${p.marcadaPor}` : ""}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card titulo="Etiquetas">
        <EtiquetasOrden
          codigoOrden={orden.codigo}
          guia={orden.guias.map((g) => g.numero).join(", ") || null}
          etiquetas={orden.posiciones.map((p) => ({
            codigoBarras: p.codigoBarras,
            descripcion: p.descripcion,
            bultos: p.cantidadBultos,
          }))}
        />
      </Card>

      <Card titulo="Bitácora de carga">
        {errorEventos ? <p className="mb-2 text-sm text-red-600 dark:text-red-400">{errorEventos}</p> : null}
        {eventos.length === 0 ? (
          <p className="text-sm text-text-secondary">Todavía no se escanea nada en esta orden.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {eventos.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="text-xs text-text-secondary">{formatearFechaHora(e.ocurridoEn)}</span>
                <StatusChip texto={etiquetaEstadoPosicion(e.tipo)} tono={tonoEstadoPosicion(e.tipo)} />
                <span className="text-ink">{e.descripcion}</span>
                <span className="font-mono text-xs text-text-secondary">{e.codigoBarras}</span>
                <span className="text-xs text-text-secondary">por {e.usuario}</span>
                {e.observacion ? <span className="text-xs text-text-secondary">«{e.observacion}»</span> : null}
                {e.evidenciaUrl ? (
                  <a href={urlDelServidor(e.evidenciaUrl)} target="_blank" rel="noreferrer" className="text-xs text-link">
                    Ver foto
                  </a>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
