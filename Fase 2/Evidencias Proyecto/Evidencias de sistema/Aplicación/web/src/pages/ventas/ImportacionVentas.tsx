import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { corregirFila, filasPorEnviar, netoRegistrado, type CargaVentas, type FilaImportada } from "../../lib/cargasVentas";
import { mensajeDeError } from "../../lib/erroresApi";
import { formatearCLP, formatearFecha } from "../../lib/formato";
import type { VentaImportada } from "../../lib/importarVenta";
import { enviarFilas, guardarFilasCarga } from "../../services/cargas.service";
import type { ComunaZona } from "../../types";
import { CorreccionVenta } from "./CorreccionVenta";

function resumenProductos(venta: VentaImportada) {
  const bultos = venta.productos.reduce((total, p) => total + p.cantidad, 0);
  const nombres = venta.productos.map((p) => p.descripcion).join(", ");
  return (
    <div className="flex flex-col">
      <span className="whitespace-nowrap">
        {venta.productos.length} {venta.productos.length === 1 ? "línea" : "líneas"} · {bultos}{" "}
        {bultos === 1 ? "bulto" : "bultos"}
      </span>
      <span className="max-w-[16rem] truncate text-xs text-text-secondary" title={nombres}>
        {nombres}
      </span>
    </div>
  );
}

function ListaTexto({ textos, tono }: { textos: string[]; tono: "error" | "aviso" }) {
  if (textos.length === 0) return null;
  const color = tono === "error" ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-300";
  return (
    <ul className={`list-disc pl-4 text-xs ${color}`}>
      {textos.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

interface ImportacionVentasProps {
  carga: CargaVentas;
  comunas: ComunaZona[];
  /** Vuelve a la pantalla de cargas; el archivo queda en el historial. */
  onVolver: () => void;
}

/**
 * Listado de un archivo: lo que falta enviar, lo que entró (con el neto que calculó la base) y lo que la API
 * rechazó (con su motivo). Al reenviar solo van las rechazadas y las que nunca se enviaron: las registradas no.
 */
export function ImportacionVentas({ carga, comunas, onVolver }: ImportacionVentasProps) {
  const [filas, setFilas] = useState<FilaImportada[]>(() => carga.filas);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [corrigiendoId, setCorrigiendoId] = useState<string | null>(null);

  // El historial de cargas refleja en qué va cada venta del archivo.
  useEffect(() => {
    guardarFilasCarga(carga.id, filas);
  }, [carga.id, filas]);

  const porEnviar = filasPorEnviar(filas);
  const pendientes = filas.filter((f) => f.estado === "lista" || f.estado === "con_errores" || f.estado === "enviando");
  const registradas = filas.filter((f) => f.estado === "registrada");
  const rechazadas = filas.filter((f) => f.estado === "rechazada");
  const corrigiendo = filas.find((f) => f.id === corrigiendoId);
  const soloRechazadas = porEnviar.length > 0 && porEnviar.every((f) => f.estado === "rechazada");

  async function enviar() {
    setError(null);
    setCorrigiendoId(null);
    const ids = new Set(porEnviar.map((f) => f.id));
    const antes = filas;
    setFilas(antes.map((f) => (ids.has(f.id) ? { ...f, estado: "enviando" } : f)));
    setEnviando(true);
    try {
      setFilas(await enviarFilas(antes, comunas));
    } catch (e) {
      setFilas(antes);
      setError(
        `${mensajeDeError(e, {}, "No se pudo enviar el archivo.")} Ninguna venta de este envío quedó marcada como registrada; ` +
          "si fue un corte de conexión, revisa el listado de ventas antes de reenviar.",
      );
    } finally {
      setEnviando(false);
    }
  }

  function guardarCorreccion(id: string, venta: VentaImportada) {
    setFilas((prev) => prev.map((f) => (f.id === id ? corregirFila(f, venta) : f)));
    setCorrigiendoId(null);
  }

  const botonCorregir = (f: FilaImportada) => (
    <button
      type="button"
      onClick={() => setCorrigiendoId(f.id)}
      disabled={enviando}
      className="text-sm font-semibold text-link hover:underline disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      Corregir
    </button>
  );

  const columnaFolio: ColumnaTabla<FilaImportada> = {
    encabezado: "Folio",
    className: "whitespace-nowrap",
    render: (f) => <span className="font-medium">{f.venta.folio || "—"}</span>,
  };
  const columnaCliente: ColumnaTabla<FilaImportada> = {
    encabezado: "Cliente",
    render: (f) => (
      <div className="flex flex-col">
        <span>{f.venta.cliente || "—"}</span>
        {f.venta.rutCliente ? <span className="text-xs text-text-secondary">{f.venta.rutCliente}</span> : null}
      </div>
    ),
  };
  const columnaDestino: ColumnaTabla<FilaImportada> = {
    encabezado: "Destino",
    render: (f) => (
      <div className="flex flex-col">
        <span>{f.venta.direccion || "—"}</span>
        <span className="text-xs text-text-secondary">{f.venta.comuna || "—"}</span>
      </div>
    ),
  };

  const columnasPendientes: ColumnaTabla<FilaImportada>[] = [
    columnaFolio,
    columnaCliente,
    columnaDestino,
    { encabezado: "Productos", render: (f) => resumenProductos(f.venta) },
    {
      encabezado: "Despacho",
      className: "whitespace-nowrap",
      render: (f) => (f.venta.fechaDespacho ? formatearFecha(f.venta.fechaDespacho) : "—"),
    },
    {
      encabezado: "Estado",
      render: (f) => (
        <div className="flex min-w-[12rem] flex-col gap-1">
          <span>
            {f.estado === "lista" ? <StatusChip texto="Lista para enviar" tono="info" /> : null}
            {f.estado === "con_errores" ? <StatusChip texto="Le faltan datos" tono="peligro" /> : null}
            {f.estado === "enviando" ? <StatusChip texto="Enviando..." tono="info" /> : null}
          </span>
          {f.estado === "con_errores" ? <ListaTexto textos={f.errores} tono="error" /> : null}
          <ListaTexto textos={f.venta.avisos} tono="aviso" />
        </div>
      ),
    },
    {
      encabezado: "",
      className: "whitespace-nowrap text-right",
      render: (f) => (f.estado === "con_errores" ? botonCorregir(f) : null),
    },
  ];

  const columnasRegistradas: ColumnaTabla<FilaImportada>[] = [
    {
      encabezado: "Folio",
      className: "whitespace-nowrap",
      render: (f) => (
        <Link to={`/ventas/${f.registro!.ventaId}`} className="font-medium text-link">
          {f.venta.folio}
        </Link>
      ),
    },
    columnaCliente,
    columnaDestino,
    { encabezado: "Líneas", render: (f) => f.registro!.lineas },
    { encabezado: "Neto", className: "whitespace-nowrap", render: (f) => formatearCLP(f.registro!.neto) },
  ];

  const columnasRechazadas: ColumnaTabla<FilaImportada>[] = [
    columnaFolio,
    columnaCliente,
    columnaDestino,
    {
      encabezado: "Motivo",
      render: (f) => (
        <div className="flex min-w-[14rem] flex-col gap-1">
          <span className="text-sm text-red-600 dark:text-red-400">{f.rechazo?.mensaje}</span>
          {f.rechazo?.deConfiguracion ? (
            <span className="text-xs text-text-secondary">
              Es de configuración, no del archivo: avisa a quien administra las tarifas y vuelve a enviarla tal cual.
            </span>
          ) : null}
        </div>
      ),
    },
    { encabezado: "", className: "whitespace-nowrap text-right", render: botonCorregir },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Card titulo={`Archivo cargado: ${carga.nombreArchivo}`}>
        <p className="text-sm text-text-secondary">
          {filas.length} {filas.length === 1 ? "venta" : "ventas"} en el archivo · {registradas.length} registradas
          {registradas.length > 0 ? ` (neto ${formatearCLP(netoRegistrado(filas))})` : ""} · {rechazadas.length} rechazadas.
          El precio de cada venta lo calcula la base al registrarla.
        </p>
        <ListaTexto textos={carga.avisos} tono="aviso" />
      </Card>

      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      {corrigiendo ? (
        <CorreccionVenta
          key={corrigiendo.id}
          venta={corrigiendo.venta}
          motivo={corrigiendo.rechazo?.mensaje ?? corrigiendo.errores.join(" ")}
          comunas={comunas}
          onGuardar={(venta) => guardarCorreccion(corrigiendo.id, venta)}
          onCancelar={() => setCorrigiendoId(null)}
        />
      ) : null}

      {pendientes.length > 0 ? (
        <Card titulo="Por enviar">
          <Table columnas={columnasPendientes} filas={pendientes} obtenerLlave={(f) => f.id} />
        </Card>
      ) : null}

      {rechazadas.length > 0 ? (
        <Card titulo={`Rechazadas (${rechazadas.length})`}>
          <Table columnas={columnasRechazadas} filas={rechazadas} obtenerLlave={(f) => f.id} />
        </Card>
      ) : null}

      {registradas.length > 0 ? (
        <Card titulo={`Registradas (${registradas.length})`}>
          <Table columnas={columnasRegistradas} filas={registradas} obtenerLlave={(f) => f.id} />
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={enviar} disabled={porEnviar.length === 0 || enviando}>
          {enviando
            ? "Enviando..."
            : porEnviar.length === 0
              ? "Enviar"
              : soloRechazadas
                ? `Reenviar ${porEnviar.length} ${porEnviar.length === 1 ? "rechazada" : "rechazadas"}`
                : `Enviar ${porEnviar.length} ${porEnviar.length === 1 ? "venta" : "ventas"}`}
        </Button>
        <Button variante="secundario" onClick={onVolver} disabled={enviando}>
          Volver a cargas
        </Button>
        {registradas.length > 0 ? (
          <Link to="/ventas" className="text-sm font-medium text-link hover:underline">
            Ver ventas registradas
          </Link>
        ) : null}
      </div>
    </div>
  );
}
