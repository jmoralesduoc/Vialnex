import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Icono, Input, MenuAcciones, Modal, Select, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { MOTIVOS_ANULACION, puedeAnularse } from "../../lib/anulacionVenta";
import { mensajeDeError } from "../../lib/erroresApi";
import { ESTADOS_VENTA, etiquetaEstadoVenta, tonoEstadoVenta } from "../../lib/estados";
import { formatearCLP, formatearFecha } from "../../lib/formato";
import { anularVenta, listarVentas } from "../../services/ventas.service";
import type { Venta } from "../../types";

interface Filtros {
  estado: string;
  cliente: string;
}

/** Las ventas guardadas en la base. Los filtros los aplica la API (`?estado=` y `?cliente=`). */
export function ListadoVentas() {
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [filtros, setFiltros] = useState<Filtros>({ estado: "", cliente: "" });

  const [porAnular, setPorAnular] = useState<Venta | null>(null);
  const [motivo, setMotivo] = useState(MOTIVOS_ANULACION[0]!.valor);
  const [detalle, setDetalle] = useState("");
  const [anulando, setAnulando] = useState(false);
  const [errorAnular, setErrorAnular] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError(null);
    listarVentas({ estado: filtros.estado || undefined, cliente: filtros.cliente || undefined })
      .then((lista) => {
        if (vigente) setVentas(lista);
      })
      .catch((e: unknown) => {
        if (vigente) setError(mensajeDeError(e, {}, "No se pudieron cargar las ventas."));
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [filtros]);

  // «Todos» no incluye las anuladas: para verlas se elige el estado «Anulada».
  const visibles = useMemo(
    () => (filtros.estado ? ventas : ventas.filter((v) => v.estado !== "anulada")),
    [ventas, filtros.estado],
  );

  function buscar(evento: FormEvent) {
    evento.preventDefault();
    setFiltros((f) => ({ ...f, cliente: busqueda.trim() }));
  }

  function abrirAnulacion(venta: Venta) {
    setPorAnular(venta);
    setMotivo(MOTIVOS_ANULACION[0]!.valor);
    setDetalle("");
    setErrorAnular(null);
  }

  function cerrarAnulacion() {
    if (!anulando) setPorAnular(null);
  }

  async function confirmarAnulacion() {
    if (!porAnular) return;
    setErrorAnular(null);
    setAnulando(true);
    try {
      await anularVenta(porAnular.id, { motivo, detalle: detalle.trim() || undefined });
      setVentas((lista) => lista.map((v) => (v.id === porAnular.id ? { ...v, estado: "anulada" } : v)));
      setAviso(`Venta #${porAnular.id} anulada.`);
      setPorAnular(null);
    } catch (e) {
      setErrorAnular(mensajeDeError(e, {}, "No se pudo anular la venta."));
    } finally {
      setAnulando(false);
    }
  }

  const columnas: ColumnaTabla<Venta>[] = [
    {
      encabezado: "Venta",
      className: "whitespace-nowrap",
      render: (v) => (
        <Link to={`/ventas/${v.id}`} className="font-medium text-link">
          #{v.id}
        </Link>
      ),
    },
    { encabezado: "Cliente", render: (v) => v.cliente.nombre || v.destinatario || "—" },
    { encabezado: "Destino", render: (v) => [v.comuna, v.zona].filter(Boolean).join(" · ") },
    { encabezado: "Neto", className: "whitespace-nowrap", render: (v) => formatearCLP(v.neto) },
    {
      encabezado: "Estado",
      render: (v) => <StatusChip texto={etiquetaEstadoVenta(v.estado)} tono={tonoEstadoVenta(v.estado)} />,
    },
    { encabezado: "Orden", className: "whitespace-nowrap", render: (v) => v.orden ?? "—" },
    {
      encabezado: "Despacho",
      className: "whitespace-nowrap",
      render: (v) => (v.fechaDespacho ? formatearFecha(v.fechaDespacho) : "—"),
    },
    {
      encabezado: "",
      className: "w-12 text-right",
      render: (v) => (
        <MenuAcciones
          soloIcono
          etiquetaAccesible={`Acciones de la venta #${v.id}`}
          acciones={[
            { etiqueta: "Ver detalle", to: `/ventas/${v.id}` },
            { etiqueta: "Anular venta", peligro: true, deshabilitada: !puedeAnularse(v), onClick: () => abrirAnulacion(v) },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-ink">Ventas</h1>
        <Link to="/ventas/nueva">
          <Button>Nueva venta</Button>
        </Link>
      </div>

      <Card>
        <form onSubmit={buscar} className="mb-4 grid items-end gap-4 md:grid-cols-[1fr_1fr_auto]">
          <Input label="Cliente" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          <Select
            label="Estado"
            value={filtros.estado}
            onChange={(e) => setFiltros((f) => ({ ...f, estado: e.target.value }))}
            opciones={[
              { valor: "", etiqueta: "Todos (sin anuladas)" },
              ...ESTADOS_VENTA.map((estado) => ({ valor: estado, etiqueta: etiquetaEstadoVenta(estado) })),
            ]}
          />
          <Button type="submit" variante="secundario">
            Buscar
          </Button>
        </form>

        {error ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        {aviso ? (
          <p role="status" className="mb-3 text-sm text-text-secondary">
            {aviso}
          </p>
        ) : null}
        {cargando ? (
          <p className="text-sm text-text-secondary">Cargando...</p>
        ) : (
          <Table columnas={columnas} filas={visibles} obtenerLlave={(v) => String(v.id)} vacioMensaje="No hay ventas." />
        )}
      </Card>

      <Modal
        abierto={porAnular !== null}
        titulo={`Anular venta #${porAnular?.id ?? ""}`}
        subtitulo={
          porAnular
            ? [
                porAnular.cliente.nombre || porAnular.destinatario,
                formatearCLP(porAnular.neto),
                porAnular.fechaDespacho ? `despacho ${formatearFecha(porAnular.fechaDespacho)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        icono={
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
            <Icono nombre="prohibido" tamano={22} />
          </span>
        }
        onCerrar={cerrarAnulacion}
        pie={
          <>
            <Button variante="secundario" onClick={cerrarAnulacion} disabled={anulando}>
              Cancelar
            </Button>
            <Button variante="peligro" onClick={confirmarAnulacion} disabled={anulando}>
              {anulando ? "Anulando..." : `Anular venta #${porAnular?.id ?? ""}`}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Motivo"
            requerido
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            opciones={MOTIVOS_ANULACION.map((m) => ({ valor: m.valor, etiqueta: m.etiqueta }))}
          />

          <div className="flex flex-col gap-1">
            <label htmlFor="detalle-anulacion" className="text-sm font-medium text-ink">
              Detalle <span className="font-normal text-text-secondary">(opcional)</span>
            </label>
            <textarea
              id="detalle-anulacion"
              rows={3}
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              placeholder="Ej.: el cliente llamó para cancelar el pedido"
              className="resize-none rounded-lg border border-border px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-text-secondary focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-lg bg-bg px-3.5 py-3 text-sm text-text-secondary">
            <Icono nombre="info" tamano={16} className="mt-0.5 shrink-0" />
            <p>
              La venta quedará como <strong className="font-semibold text-ink">Anulada</strong> y ya no se podrá generar
              su orden de transporte. No se borra: queda registrado quién la anuló, cuándo y por qué.
            </p>
          </div>

          {errorAnular ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {errorAnular}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
