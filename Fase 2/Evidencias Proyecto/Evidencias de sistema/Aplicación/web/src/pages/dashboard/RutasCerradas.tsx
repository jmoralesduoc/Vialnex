import { useState } from "react";
import { Link } from "react-router-dom";
import { urlDelServidor } from "../../api/cliente";
import { Button, Card, StatusChip } from "../../components/ui";
import { mensajeDeError } from "../../lib/erroresApi";
import { formatearFecha, formatearFechaHora } from "../../lib/formato";
import { obtenerRuta } from "../../services/rutas.service";
import type { DetalleRuta, ParadaRuta, Ruta } from "../../types";

function Imagen({ url, texto }: { url: string; texto: string }) {
  const completa = urlDelServidor(url);
  return (
    <a href={completa} target="_blank" rel="noreferrer" className="inline-block">
      <img src={completa} alt={texto} className="h-24 w-32 rounded border border-border bg-white object-contain" />
      <span className="mt-0.5 block text-xs text-text-secondary">{texto}</span>
    </a>
  );
}

function Parada({ parada }: { parada: ParadaRuta }) {
  const e = parada.entrega;
  return (
    <li className="px-3 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-ink">
          <span className="mr-2 font-semibold">{parada.secuencia}.</span>
          {parada.orden.codigo} · {parada.destinatario || "—"} · {parada.comuna || "—"}
        </p>
        {!parada.resuelta ? (
          <StatusChip texto="Sin resultado" tono="neutro" />
        ) : parada.entregada ? (
          <StatusChip texto="Entregada" tono="exito" />
        ) : (
          <StatusChip texto="Fallida" tono="advertencia" />
        )}
      </div>
      {!parada.resuelta ? null : !e ? (
        <p className="mt-1 text-xs text-text-secondary">La API todavía no envía la foto, la firma ni la nota de esta entrega.</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-start gap-4">
          {e.fotoUrl ? <Imagen url={e.fotoUrl} texto="Foto" /> : null}
          {e.firmaUrl ? <Imagen url={e.firmaUrl} texto="Firma" /> : null}
          <dl className="min-w-[12rem] flex-1 text-xs">
            {e.ocurridoEn ? (
              <div>
                <dt className="inline text-text-secondary">Registrada: </dt>
                <dd className="inline text-ink">
                  {formatearFechaHora(e.ocurridoEn)}
                  {e.registradaPor ? ` · ${e.registradaPor}` : ""}
                </dd>
              </div>
            ) : null}
            {e.motivo ? (
              <div>
                <dt className="inline text-text-secondary">Motivo: </dt>
                <dd className="inline text-ink">{e.motivo}</dd>
              </div>
            ) : null}
            <div>
              <dt className="inline text-text-secondary">Nota: </dt>
              <dd className="inline text-ink">{e.observacion || "Sin nota"}</dd>
            </div>
          </dl>
        </div>
      )}
    </li>
  );
}

/** Rutas cerradas; al abrir una se ve lo que registró el conductor en cada parada. */
export function RutasCerradas({ rutas, vacioMensaje = "Todavía no hay rutas cerradas." }: { rutas: Ruta[]; vacioMensaje?: string }) {
  const [abierta, setAbierta] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<DetalleRuta | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function alternar(id: number) {
    if (abierta === id) {
      setAbierta(null);
      return;
    }
    setAbierta(id);
    setDetalle(null);
    setError(null);
    setCargando(true);
    try {
      setDetalle(await obtenerRuta(id));
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudo cargar la ruta."));
    } finally {
      setCargando(false);
    }
  }

  return (
    <Card titulo="Fotos, firmas y notas de cada entrega">
      {rutas.length === 0 ? (
        <p className="text-sm text-text-secondary">{vacioMensaje}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rutas.map((r) => (
            <li key={r.id}>
              <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm">
                <p className="text-ink">
                  <Link to={`/rutas/${r.id}`} className="font-medium text-link">
                    {r.codigo}
                  </Link>{" "}
                  · {r.fecha ? formatearFecha(r.fecha) : "—"} · {r.vehiculo.patente} · {r.conductor?.nombre ?? "Sin conductor"} ·{" "}
                  {r.resueltas} de {r.paradas} paradas con resultado
                </p>
                <Button variante="secundario" onClick={() => alternar(r.id)} aria-expanded={abierta === r.id}>
                  {abierta === r.id ? "Ocultar" : "Ver entregas"}
                </Button>
              </div>
              {abierta === r.id ? (
                <div className="border-t border-border bg-bg px-3 py-2">
                  {cargando ? (
                    <p className="text-sm text-text-secondary">Cargando...</p>
                  ) : error ? (
                    <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                  ) : detalle && detalle.paradas.length === 0 ? (
                    <p className="text-sm text-text-secondary">La ruta no tiene paradas.</p>
                  ) : detalle ? (
                    <ol className="divide-y divide-border">
                      {detalle.paradas.map((p) => (
                        <Parada key={p.id} parada={p} />
                      ))}
                    </ol>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
