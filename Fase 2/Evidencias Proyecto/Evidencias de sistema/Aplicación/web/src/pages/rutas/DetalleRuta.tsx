import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, Card, Select, StatusChip } from "../../components/ui";
import { mensajeDeError, SIN_PERMISO_RUTAS } from "../../lib/erroresApi";
import { resultadoParada, tonoEstadoRuta } from "../../lib/estados";
import { formatearFecha, formatearFechaHora } from "../../lib/formato";
import { listarOrdenesSinRuta } from "../../services/ordenes.service";
import { agregarOrdenes, cerrarRuta, obtenerRuta } from "../../services/rutas.service";
import { ETIQUETA_ESTADO_RUTA, type DetalleRuta as Detalle, type OrdenParaRuta } from "../../types";

/** Una ruta con sus paradas en el orden del recorrido, tal como las guarda la API. */
export function DetalleRuta() {
  const { id } = useParams<{ id: string }>();
  const [ruta, setRuta] = useState<Detalle | null>(null);
  const [ordenes, setOrdenes] = useState<OrdenParaRuta[]>([]);
  const [ordenElegida, setOrdenElegida] = useState("");
  const [cargando, setCargando] = useState(true);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const detalle = await obtenerRuta(Number(id));
      setRuta(detalle);
      if (detalle.estado !== "cerrada") {
        listarOrdenesSinRuta().then(setOrdenes, () => setOrdenes([]));
      }
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudo cargar la ruta."));
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function operar(hacer: () => Promise<Detalle>, porDefecto: string) {
    setError(null);
    setTrabajando(true);
    try {
      setRuta(await hacer());
      setOrdenElegida("");
    } catch (e) {
      setError(mensajeDeError(e, SIN_PERMISO_RUTAS, porDefecto));
    } finally {
      setTrabajando(false);
      await cargar();
    }
  }

  if (cargando) return <p className="text-sm text-text-secondary">Cargando...</p>;

  if (!ruta) {
    return (
      <Card className="max-w-md">
        <p className="text-sm text-red-600 dark:text-red-400">{error ?? "Esa ruta no existe."}</p>
        <Link to="/rutas" className="mt-2 inline-block text-sm text-link">
          Volver a rutas
        </Link>
      </Card>
    );
  }

  const resueltas = ruta.paradas.filter((p) => p.resuelta).length;
  const entregadas = ruta.paradas.filter((p) => p.entregada).length;
  const abierta = ruta.estado !== "cerrada";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Ruta {ruta.codigo}</h1>
          <p className="text-sm text-text-secondary">
            {ruta.fecha ? formatearFecha(ruta.fecha) : "Sin fecha"} · camión {ruta.vehiculo.patente} ·{" "}
            {ruta.conductor?.nombre ?? "sin conductor"}
          </p>
        </div>
        <StatusChip texto={ETIQUETA_ESTADO_RUTA[ruta.estado] ?? ruta.estado} tono={tonoEstadoRuta(ruta.estado)} />
      </div>

      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      <Card titulo="Avance">
        <p className="text-sm text-ink">
          {resueltas} de {ruta.paradas.length} paradas con resultado · {entregadas} entregadas
          {resueltas > entregadas ? ` · ${resueltas - entregadas} no entregadas` : ""}
        </p>
        <p className="mt-1 text-xs text-text-secondary">
          {ruta.salidaEn ? `Salió el ${formatearFechaHora(ruta.salidaEn)}` : "Todavía no sale"}
          {ruta.cierreEn ? ` · cerrada el ${formatearFechaHora(ruta.cierreEn)}` : ""}
        </p>
        {abierta ? (
          <div className="mt-3">
            <Button
              variante="secundario"
              cargando={trabajando}
              onClick={() => {
                if (window.confirm(`¿Cerrar la ruta ${ruta.codigo}?`)) operar(() => cerrarRuta(ruta.id), "No se pudo cerrar la ruta.");
              }}
            >
              Cerrar ruta
            </Button>
          </div>
        ) : null}
      </Card>

      <Card titulo={`Paradas (${ruta.paradas.length})`}>
        {ruta.paradas.length === 0 ? (
          <p className="text-sm text-text-secondary">La ruta no tiene órdenes todavía.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-bg">
                <tr>
                  {["#", "Orden", "Destinatario", "Dirección", "Ventana", "Teléfono", "Resultado"].map((encabezado) => (
                    <th key={encabezado} className="px-3 py-2 text-left font-semibold text-text-secondary">
                      {encabezado}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface">
                {ruta.paradas.map((p) => {
                  const resultado = resultadoParada(p);
                  return (
                    <tr key={p.id}>
                      <td className="px-3 py-2 font-semibold text-ink">{p.secuencia}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <Link to={`/ordenes/${p.orden.id}`} className="text-link">
                          {p.orden.codigo}
                        </Link>
                        {p.guia ? <span className="block text-xs text-text-secondary">{p.guia}</span> : null}
                      </td>
                      <td className="px-3 py-2 text-ink">{p.destinatario ?? "—"}</td>
                      <td className="px-3 py-2 text-ink">{[p.direccion, p.comuna].filter(Boolean).join(", ") || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-ink">
                        {p.ventanaDesde && p.ventanaHasta ? `${p.ventanaDesde} a ${p.ventanaHasta}` : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-ink">{p.telefono ?? "—"}</td>
                      <td className="px-3 py-2">
                        <StatusChip texto={resultado.texto} tono={resultado.tono} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {abierta ? (
        <Card titulo="Agregar una orden al final del recorrido">
          <div className="grid items-end gap-3 md:grid-cols-[1fr_auto]">
            <Select
              label="Orden"
              value={ordenElegida}
              onChange={(e) => setOrdenElegida(e.target.value)}
              opciones={[
                { valor: "", etiqueta: ordenes.length === 0 ? "No hay órdenes sin ruta" : "Selecciona una orden", deshabilitada: true },
                ...ordenes.map((o) => ({ valor: String(o.id), etiqueta: `${o.codigo} · ${o.cliente || "—"} · ${o.comuna || "—"}` })),
              ]}
            />
            <Button
              disabled={!ordenElegida}
              cargando={trabajando}
              onClick={() => operar(() => agregarOrdenes(ruta.id, [Number(ordenElegida)]), "No se pudo agregar la orden.")}
            >
              Agregar
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
