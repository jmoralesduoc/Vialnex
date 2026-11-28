import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { resumenCierreRuta } from "../../lib/cierreDia";
import { mensajeDeError, SIN_PERMISO_RUTAS } from "../../lib/erroresApi";
import { resultadoParada, tonoEstadoRuta } from "../../lib/estados";
import { formatearFecha, formatearFechaHora } from "../../lib/formato";
import { olvidarMonitoreo } from "../../services/monitoreo.service";
import { cerrarRuta } from "../../services/rutas.service";
import { ETIQUETA_ESTADO_RUTA, type CamionOperacion, type DetalleRuta, type ParadaRuta } from "../../types";

const COLUMNAS_PARADAS: ColumnaTabla<ParadaRuta>[] = [
  { encabezado: "#", render: (p) => p.secuencia },
  {
    encabezado: "Orden",
    className: "whitespace-nowrap",
    render: (p) => (
      <Link to={`/ordenes/${p.orden.id}`} className="text-link">
        {p.orden.codigo}
      </Link>
    ),
  },
  { encabezado: "Destinatario", render: (p) => p.destinatario ?? "—" },
  { encabezado: "Dirección", render: (p) => [p.direccion, p.comuna].filter(Boolean).join(", ") || "—" },
  {
    encabezado: "Resultado",
    render: (p) => {
      const r = resultadoParada(p);
      return (
        <div className="flex flex-col gap-0.5">
          <StatusChip texto={r.texto} tono={r.tono} />
          {p.entrega?.motivo ? <span className="text-xs text-text-secondary">{p.entrega.motivo}</span> : null}
        </div>
      );
    },
  },
  {
    encabezado: "Hora",
    className: "whitespace-nowrap",
    render: (p) => (p.entrega?.ocurridoEn ? formatearFechaHora(p.entrega.ocurridoEn) : "—"),
  },
];

interface FilaProps {
  ruta: DetalleRuta;
  /** Bultos del camión, si está entre los que sigue el monitoreo (solo los de rutas abiertas). */
  operacion: CamionOperacion | undefined;
  onCerrada: () => void;
}

function RutaDelDia({ ruta, operacion, onCerrada }: FilaProps) {
  const [cerrando, setCerrando] = useState(false);
  const [error, setError] = useState("");
  const resumen = resumenCierreRuta(ruta);
  const abierta = ruta.estado !== "cerrada";

  async function cerrar() {
    if (!window.confirm(`¿Cerrar la ruta ${ruta.codigo} del camión ${ruta.vehiculo.patente}?`)) return;
    setError("");
    setCerrando(true);
    try {
      await cerrarRuta(ruta.id);
      olvidarMonitoreo();
      onCerrada();
    } catch (e) {
      setError(mensajeDeError(e, SIN_PERMISO_RUTAS, "No se pudo cerrar la ruta."));
    } finally {
      setCerrando(false);
    }
  }

  return (
    <Card
      titulo={`Camión ${ruta.vehiculo.patente}`}
      acciones={<StatusChip texto={ETIQUETA_ESTADO_RUTA[ruta.estado] ?? ruta.estado} tono={tonoEstadoRuta(ruta.estado)} />}
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-secondary">
          <Link to={`/rutas/${ruta.id}`} className="text-link">
            {ruta.codigo}
          </Link>{" "}
          · {ruta.fecha ? formatearFecha(ruta.fecha) : "sin fecha"} · conductor: {ruta.conductor?.nombre ?? "sin conductor"}
        </p>

        <p className="text-sm text-ink">
          {resumen.entregadas} entregadas · {resumen.noEntregadas} no entregadas · {resumen.pendientes} pendientes (de{" "}
          {resumen.total} paradas)
          {operacion ? ` · ${operacion.bultosEntregados} de ${operacion.bultosTotales} bultos en paradas entregadas` : ""}
        </p>

        <p className="text-xs text-text-secondary">
          {ruta.salidaEn ? `Salió el ${formatearFechaHora(ruta.salidaEn)}` : "Todavía no sale"}
          {ruta.cierreEn ? ` · cerrada el ${formatearFechaHora(ruta.cierreEn)}` : ""}
        </p>

        {operacion && operacion.observaciones.length > 0 ? (
          <ul className="list-disc pl-5 text-sm text-amber-700 dark:text-amber-300">
            {operacion.observaciones.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        ) : null}

        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

        {abierta ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button variante={resumen.porCerrar ? "primario" : "secundario"} cargando={cerrando} onClick={cerrar}>
              Cerrar ruta
            </Button>
            {resumen.pendientes > 0 ? (
              <span className="text-xs text-text-secondary">
                Quedan {resumen.pendientes} paradas sin resultado: la base decide si deja cerrarla.
              </span>
            ) : null}
          </div>
        ) : null}

        <details className="group">
          <summary className="cursor-pointer text-sm font-medium text-link">Ver paradas y lo entregado</summary>
          <div className="mt-3">
            <Table
              columnas={COLUMNAS_PARADAS}
              filas={ruta.paradas}
              obtenerLlave={(p) => String(p.id)}
              vacioMensaje="La ruta no tiene paradas."
            />
          </div>
        </details>
      </div>
    </Card>
  );
}

interface Props {
  rutas: DetalleRuta[];
  camiones: CamionOperacion[];
  onCerrada: () => void;
}

/** El cierre del día en un solo lugar: cada camión con su ruta, lo entregado y el botón para cerrarla. */
export function CierreDelDia({ rutas, camiones, onCerrada }: Props) {
  const porCerrar = rutas.filter((r) => resumenCierreRuta(r).porCerrar).length;
  return (
    <section aria-labelledby="titulo-cierre" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-cierre" className="text-lg font-semibold text-ink">
          Cierre del día
        </h2>
        <p className="text-sm text-text-secondary">
          {rutas.length === 0
            ? "No hay rutas de hoy ni abiertas."
            : porCerrar > 0
              ? `${porCerrar} ${porCerrar === 1 ? "ruta lista" : "rutas listas"} para cerrar`
              : "Ninguna ruta está lista para cerrar todavía."}
        </p>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {rutas.map((r) => (
          <RutaDelDia
            key={r.id}
            ruta={r}
            operacion={camiones.find((c) => c.patente === r.vehiculo.patente && c.ruta === r.codigo)}
            onCerrada={onCerrada}
          />
        ))}
      </div>
    </section>
  );
}
