import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { urlDelServidor } from "../../api/cliente";
import { Button, Card, Input, Modal, Select, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { useAuth } from "../../hooks/useAuth";
import { ACCEPT_ARCHIVO_DOCUMENTO, errorArchivoDocumento } from "../../lib/archivoDocumento";
import { faltaEnDocumento, puedeEditarDocumentos } from "../../lib/documentosVehiculo";
import { mensajeDeError } from "../../lib/erroresApi";
import { fechaIso, resumenDisponibilidad, tonoEstadoIndisponibilidad } from "../../lib/disponibilidad";
import {
  documentosPendientes,
  estadoVencimiento,
  ETIQUETA_ESTADO_VENCIMIENTO,
  marcaDocumentos,
  textoVencimiento,
  tonoEstadoVencimiento,
} from "../../lib/flota";
import { formatearFecha } from "../../lib/formato";
import {
  listarIndisponibilidades,
  marcarDisponible,
  reportarIndisponibilidad,
} from "../../services/disponibilidad.service";
import {
  actualizarFichaCamion,
  listarCamiones,
  listarTiposDocumento,
  registrarDocumento,
} from "../../services/flota.service";
import { listarAvisos, listarProveedores } from "../../services/proveedores.service";
import { SeccionProveedores } from "./SeccionProveedores";
import { listarRutas } from "../../services/rutas.service";
import {
  ETIQUETA_ESTADO_INDISPONIBILIDAD,
  ETIQUETA_MOTIVO_INDISPONIBILIDAD,
  MOTIVOS_INDISPONIBILIDAD,
  type Camion,
  type AvisoProveedor,
  type Indisponibilidad,
  type MotivoIndisponibilidad,
  type Proveedor,
  type Ruta,
  type TipoDocumento,
  type TipoDocumentoVehiculo,
} from "../../types";

const OPCIONES_MOTIVO = MOTIVOS_INDISPONIBILIDAD.map((valor) => ({
  valor,
  etiqueta: ETIQUETA_MOTIVO_INDISPONIBILIDAD[valor],
}));

interface FormularioReporte {
  camionId: string;
  motivo: MotivoIndisponibilidad;
  detalle: string;
  desde: string;
  regreso: string;
}

function reporteVacio(camionId = "", motivo: MotivoIndisponibilidad = "falla_mecanica"): FormularioReporte {
  return { camionId, motivo, detalle: "", desde: fechaIso(), regreso: "" };
}

interface FormularioRenovacion {
  camionId: string;
  tipo: TipoDocumento;
  vigenteDesde: string;
  venceEn: string;
  /** El PDF o la imagen del documento nuevo; la API lo exige. */
  archivo: File | null;
  numeroDocumento: string;
  entidadEmisora: string;
  observaciones: string;
}

export function Disponibilidad() {
  const location = useLocation();
  const navigate = useNavigate();
  const { sesion } = useAuth();
  // La API deja registrar documentos solo a administración y jefatura de flota; despacho solo los ve.
  const puedeEditar = puedeEditarDocumentos(sesion?.usuario.roles ?? []);
  const [camiones, setCamiones] = useState<Camion[]>([]);
  const [tipos, setTipos] = useState<TipoDocumentoVehiculo[]>([]);
  const [rutas, setRutas] = useState<Ruta[]>([]);
  const [registros, setRegistros] = useState<Indisponibilidad[]>([]);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [avisos, setAvisos] = useState<AvisoProveedor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [errorAccion, setErrorAccion] = useState("");
  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  const [reportando, setReportando] = useState(false);
  const [reporte, setReporte] = useState<FormularioReporte>(() => reporteVacio());
  const [errorReporte, setErrorReporte] = useState("");
  const [guardandoReporte, setGuardandoReporte] = useState(false);

  const [renovando, setRenovando] = useState<FormularioRenovacion | null>(null);
  const [errorRenovacion, setErrorRenovacion] = useState("");
  const [guardandoRenovacion, setGuardandoRenovacion] = useState(false);

  // El proveedor de un camión (simulado): este es el único lugar donde se edita.
  const [camionEditando, setCamionEditando] = useState<Camion | null>(null);
  const [proveedorId, setProveedorId] = useState("");
  const [errorCamion, setErrorCamion] = useState("");
  const [guardandoCamion, setGuardandoCamion] = useState(false);

  async function cargarDatos() {
    try {
      const [listaCamiones, listaTipos, listaRutas, listaRegistros, listaProveedores, listaAvisos] = await Promise.all([
        listarCamiones(),
        listarTiposDocumento(),
        listarRutas({ abiertas: true }),
        listarIndisponibilidades(),
        listarProveedores(),
        listarAvisos(),
      ]);
      setProveedores(listaProveedores);
      setAvisos(listaAvisos);
      setCamiones(listaCamiones);
      setTipos(listaTipos);
      setRutas(listaRutas);
      setRegistros(listaRegistros);
      setErrorCarga("");
    } catch (e) {
      setErrorCarga(mensajeDeError(e, {}, "No se pudo cargar la información."));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  // Viene de un aviso de la campana: abre directo la renovación de ese documento y limpia el estado para que
  // recargar la página no la vuelva a abrir.
  useEffect(() => {
    const pedido = (location.state as { renovar?: { camionId: string; tipo: TipoDocumento } } | null)?.renovar;
    if (!pedido || cargando) return;
    if (puedeEditar) abrirRenovacion(pedido.camionId, pedido.tipo);
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, cargando]);

  const nombreProveedor = (id: string | null) => (id ? proveedores.find((p) => p.id === id)?.nombre : undefined) ?? "Sin proveedor";
  const camionPorId = useMemo(() => new Map(camiones.map((c) => [c.id, c])), [camiones]);
  const resumen = useMemo(() => resumenDisponibilidad(camiones, rutas), [camiones, rutas]);
  const pendientes = useMemo(() => documentosPendientes(camiones), [camiones]);

  function abrirReporte(camionId = "", motivo: MotivoIndisponibilidad = "falla_mecanica") {
    setReporte(reporteVacio(camionId, motivo));
    setErrorReporte("");
    setReportando(true);
  }

  async function guardarReporte(e: FormEvent) {
    e.preventDefault();
    setErrorReporte("");
    setGuardandoReporte(true);
    try {
      await reportarIndisponibilidad({
        camionId: reporte.camionId,
        motivo: reporte.motivo,
        detalle: reporte.detalle,
        desde: reporte.desde,
        regresoEstimado: reporte.regreso || null,
      });
      setReportando(false);
      await cargarDatos();
    } catch (err) {
      setErrorReporte(err instanceof Error ? err.message : "No se pudo registrar.");
    } finally {
      setGuardandoReporte(false);
    }
  }

  async function volverADisponible(id: string) {
    setErrorAccion("");
    setProcesandoId(id);
    try {
      await marcarDisponible(id);
    } catch (err) {
      setErrorAccion(err instanceof Error ? err.message : "No se pudo completar la acción.");
    } finally {
      setProcesandoId(null);
      await cargarDatos();
    }
  }

  function abrirEdicionCamion(camion: Camion) {
    setCamionEditando(camion);
    setProveedorId(camion.proveedorId ?? "");
    setErrorCamion("");
  }

  async function guardarCamion(e: FormEvent) {
    e.preventDefault();
    if (!camionEditando) return;
    setErrorCamion("");
    setGuardandoCamion(true);
    try {
      await actualizarFichaCamion(camionEditando, { proveedorId: proveedorId || null });
      setCamionEditando(null);
      await cargarDatos();
    } catch (err) {
      setErrorCamion(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setGuardandoCamion(false);
    }
  }

  function abrirRenovacion(camionId: string, tipo: TipoDocumento) {
    setRenovando({
      camionId,
      tipo,
      vigenteDesde: fechaIso(),
      venceEn: "",
      archivo: null,
      numeroDocumento: "",
      entidadEmisora: "",
      observaciones: "",
    });
    setErrorRenovacion("");
  }

  async function guardarRenovacion(e: FormEvent) {
    e.preventDefault();
    if (!renovando) return;
    const falta = faltaEnDocumento(renovando);
    if (falta || !renovando.archivo) {
      setErrorRenovacion(falta ?? "Adjunta el documento (PDF o imagen).");
      return;
    }
    setErrorRenovacion("");
    setGuardandoRenovacion(true);
    try {
      await registrarDocumento(renovando.camionId, {
        tipo: renovando.tipo,
        vigenteDesde: renovando.vigenteDesde,
        venceEn: renovando.venceEn,
        archivo: renovando.archivo,
        numeroDocumento: renovando.numeroDocumento,
        entidadEmisora: renovando.entidadEmisora,
        observaciones: renovando.observaciones,
      });
      setRenovando(null);
      await cargarDatos();
    } catch (err) {
      // Un 403 (rol sin escritura) muestra el mensaje de la API tal cual.
      setErrorRenovacion(mensajeDeError(err, {}, "No se pudo registrar el documento."));
    } finally {
      setGuardandoRenovacion(false);
    }
  }

  function enlaceDocumento(archivoUrl: string | null) {
    return archivoUrl ? (
      <a
        href={urlDelServidor(archivoUrl)}
        target="_blank"
        rel="noreferrer"
        className="text-xs font-medium text-link hover:underline"
      >
        Ver documento
      </a>
    ) : null;
  }

  function celdaDocumento(camion: Camion, tipo: TipoDocumento) {
    const documento = camion.documentos.find((d) => d.tipo === tipo);
    const fecha = documento?.fecha;
    if (!documento || !fecha) {
      return (
        <span className="flex flex-col gap-1">
          <span className="text-text-secondary">Sin documento</span>
          {puedeEditar ? (
            <button type="button" onClick={() => abrirRenovacion(camion.id, tipo)} className="text-left text-xs font-medium text-link hover:underline">
              Registrar
            </button>
          ) : null}
        </span>
      );
    }
    const estado = estadoVencimiento(fecha, new Date(), documento.diasAlerta);
    return (
      <div className="flex flex-col gap-1">
        <span className="whitespace-nowrap">{formatearFecha(fecha)}</span>
        <span className="flex flex-wrap items-center gap-2">
          <StatusChip texto={ETIQUETA_ESTADO_VENCIMIENTO[estado]} tono={tonoEstadoVencimiento(estado)} />
          {estado === "vigente" || !puedeEditar ? null : (
            <button
              type="button"
              onClick={() => abrirRenovacion(camion.id, tipo)}
              className="text-xs font-medium text-link hover:underline"
            >
              Renovar
            </button>
          )}
          {enlaceDocumento(documento.archivoUrl)}
        </span>
      </div>
    );
  }

  const documentosReporte = documentosPendientes(camiones.filter((c) => c.id === reporte.camionId));

  const columnasDocumentos: ColumnaTabla<Camion>[] = [
    { encabezado: "Camión", className: "whitespace-nowrap", render: (c) => <span className="font-medium">{c.patente}</span> },
    { encabezado: "Proveedor", render: (c) => nombreProveedor(c.proveedorId) },
    ...tipos.map((t) => ({
      encabezado: t.nombre,
      render: (c: Camion) => celdaDocumento(c, t.codigo),
    })),
    ...(puedeEditar
      ? [
          {
            encabezado: "Acciones",
            render: (c: Camion) => (
              <Button variante="secundario" onClick={() => abrirEdicionCamion(c)} aria-label={`Editar el proveedor de ${c.patente}`}>
                Editar
              </Button>
            ),
          },
        ]
      : []),
  ];

  const columnasRegistros: ColumnaTabla<Indisponibilidad>[] = [
    {
      encabezado: "Camión",
      className: "whitespace-nowrap",
      render: (r) => <span className="font-medium">{camionPorId.get(r.camionId)?.patente ?? "—"}</span>,
    },
    { encabezado: "Proveedor", render: (r) => nombreProveedor(camionPorId.get(r.camionId)?.proveedorId ?? "") },
    { encabezado: "Motivo", render: (r) => ETIQUETA_MOTIVO_INDISPONIBILIDAD[r.motivo] },
    {
      encabezado: "Detalle",
      render: (r) => <span className="block max-w-xs">{r.detalle || <span className="text-text-secondary">—</span>}</span>,
    },
    {
      encabezado: "Fechas",
      className: "whitespace-nowrap",
      render: (r) => (
        <div className="flex flex-col text-xs">
          <span>Desde: {formatearFecha(r.desde)}</span>
          {r.hasta ? (
            <span className="text-text-secondary">Volvió: {formatearFecha(r.hasta)}</span>
          ) : r.regresoEstimado ? (
            <span className="text-text-secondary">Regreso estimado: {formatearFecha(r.regresoEstimado)}</span>
          ) : null}
        </div>
      ),
    },
    {
      encabezado: "Estado",
      render: (r) => (
        <StatusChip texto={ETIQUETA_ESTADO_INDISPONIBILIDAD[r.estado]} tono={tonoEstadoIndisponibilidad(r.estado)} />
      ),
    },
    {
      encabezado: "Acciones",
      className: "whitespace-nowrap",
      render: (r) =>
        r.estado === "vigente" ? (
          <Button variante="acento" disabled={procesandoId === r.id} onClick={() => volverADisponible(r.id)}>
            Marcar disponible
          </Button>
        ) : null,
    },
  ];

  const tarjetas = [
    { etiqueta: "No disponibles", valor: resumen.noDisponibles },
    { etiqueta: "Disponibles para rutas", valor: resumen.disponibles },
    { etiqueta: "Documentos vencidos", valor: resumen.documentosVencidos },
    { etiqueta: "Documentos por vencer", valor: resumen.documentosPorVencer },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="text-xl font-semibold text-ink">Disponibilidad y documentos</h1>
          <p className="text-sm text-text-secondary">
            Los camiones son de proveedores externos: aquí se registra cuándo uno no puede salir a ruta y se
            controla la vigencia de sus documentos.
          </p>
        </div>
        <Button onClick={() => abrirReporte()}>Reportar camión no disponible</Button>
      </div>

      {cargando ? (
        <p className="text-sm text-text-secondary">Cargando...</p>
      ) : errorCarga ? (
        <Card>
          <p className="text-sm text-red-600 dark:text-red-400">{errorCarga}</p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {tarjetas.map((t) => (
              <Card key={t.etiqueta}>
                <p className="text-sm text-text-secondary">{t.etiqueta}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{t.valor}</p>
              </Card>
            ))}
          </div>

          {errorAccion ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {errorAccion}
            </p>
          ) : null}

          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold text-ink">Documentos de los camiones</h2>
            {pendientes.length > 0 ? (
              <p className="text-sm text-text-secondary">
                {pendientes.length === 1 ? "Hay 1 documento" : `Hay ${pendientes.length} documentos`} vencidos o por
                vencer.{puedeEditar ? " Cuando el proveedor entregue el documento nuevo, usa «Renovar» para registrarlo." : ""}
                {pendientes.some((d) => d.estado === "vencido") ? " Un documento vencido no bloquea rutas, pero avisa." : ""}
              </p>
            ) : null}
            <Table
              columnas={columnasDocumentos}
              filas={camiones}
              obtenerLlave={(c) => c.id}
              vacioMensaje="No hay camiones registrados."
            />
          </section>

          <SeccionProveedores
            proveedores={proveedores}
            camiones={camiones}
            avisos={avisos}
            pendientes={pendientes}
            onCambio={cargarDatos}
          />

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">Disponibilidad</h2>
            </div>
            <Table
              columnas={columnasRegistros}
              filas={registros}
              obtenerLlave={(r) => r.id}
              vacioMensaje="Ningún camión ha sido reportado como no disponible."
            />
          </section>
        </>
      )}

      <Modal abierto={reportando} titulo="Reportar camión no disponible" onCerrar={() => setReportando(false)}>
        <form onSubmit={guardarReporte} className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">
            Mientras figure como no disponible, el camión no se ofrece para rutas nuevas.
          </p>
          <Select
            label="Camión"
            requerido
            value={reporte.camionId}
            onChange={(e) => setReporte({ ...reporte, camionId: e.target.value })}
            opciones={[
              { valor: "", etiqueta: "Selecciona un camión" },
              ...camiones.map((c) => ({ valor: c.id, etiqueta: `${c.patente} · ${nombreProveedor(c.proveedorId)}${marcaDocumentos(c)}` })),
            ]}
          />
          {documentosReporte.length > 0 ? (
            <ul className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              {documentosReporte.map((d) => (
                <li key={d.tipo}>
                  {d.nombre}: {textoVencimiento(d.fecha).toLowerCase()} ({formatearFecha(d.fecha)}).
                </li>
              ))}
            </ul>
          ) : null}
          <Select
            label="Motivo"
            requerido
            value={reporte.motivo}
            onChange={(e) => setReporte({ ...reporte, motivo: e.target.value as MotivoIndisponibilidad })}
            opciones={OPCIONES_MOTIVO}
          />
          <Input
            label="Detalle"
            value={reporte.detalle}
            onChange={(e) => setReporte({ ...reporte, detalle: e.target.value })}
            placeholder="Qué informó el proveedor"
          />
          <Input
            label="No disponible desde"
            requerido
            type="date"
            value={reporte.desde}
            onChange={(e) => setReporte({ ...reporte, desde: e.target.value })}
          />
          <Input
            label="Regreso estimado (opcional)"
            type="date"
            value={reporte.regreso}
            onChange={(e) => setReporte({ ...reporte, regreso: e.target.value })}
          />
          {errorReporte ? <p className="text-sm text-red-600 dark:text-red-400">{errorReporte}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variante="secundario" onClick={() => setReportando(false)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardandoReporte}>
              Guardar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        abierto={camionEditando !== null}
        titulo={camionEditando ? `Proveedor de ${camionEditando.patente}` : ""}
        onCerrar={() => setCamionEditando(null)}
      >
        <form onSubmit={guardarCamion} className="flex flex-col gap-4">
          <Select
            label="Proveedor"
            value={proveedorId}
            onChange={(e) => setProveedorId(e.target.value)}
            opciones={[
              { valor: "", etiqueta: "Sin proveedor" },
              ...proveedores.map((p) => ({ valor: p.id, etiqueta: p.nombre })),
            ]}
          />
          <p className="text-xs text-text-secondary">
            La patente y la capacidad se cambian en el sistema, no aquí; los documentos, con «Registrar» o «Renovar».
            El proveedor todavía no se guarda en el sistema: se pierde al recargar.
          </p>
          {errorCamion ? <p className="text-sm text-red-600 dark:text-red-400">{errorCamion}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variante="secundario" onClick={() => setCamionEditando(null)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardandoCamion}>
              Guardar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        abierto={renovando !== null}
        titulo={
          renovando
            ? `Registrar o renovar ${(tipos.find((t) => t.codigo === renovando.tipo)?.nombre ?? "documento").toLowerCase()} de ${camionPorId.get(renovando.camionId)?.patente ?? ""}`
            : ""
        }
        onCerrar={() => setRenovando(null)}
      >
        {renovando ? (
          <form onSubmit={guardarRenovacion} className="flex flex-col gap-4">
            <Select
              label="Documento"
              value={renovando.tipo}
              onChange={(e) => setRenovando({ ...renovando, tipo: e.target.value })}
              opciones={tipos.map((t) => ({ valor: t.codigo, etiqueta: t.nombre }))}
            />
            <Input
              label="Vigente desde"
              requerido
              type="date"
              value={renovando.vigenteDesde}
              onChange={(e) => setRenovando({ ...renovando, vigenteDesde: e.target.value })}
            />
            <Input
              label="Vence el"
              requerido
              type="date"
              value={renovando.venceEn}
              onChange={(e) => setRenovando({ ...renovando, venceEn: e.target.value })}
            />
            <div className="flex flex-col gap-1">
              <label htmlFor="archivo-documento" className="text-sm font-medium text-ink">
                Documento (PDF o imagen) <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="archivo-documento"
                type="file"
                required
                accept={ACCEPT_ARCHIVO_DOCUMENTO}
                onChange={(e) => {
                  const archivo = e.target.files?.[0] ?? null;
                  const problema = archivo ? errorArchivoDocumento(archivo) : null;
                  setErrorRenovacion(problema ?? "");
                  setRenovando({ ...renovando, archivo: problema ? null : archivo });
                  if (problema) e.target.value = "";
                }}
                className="text-sm text-ink file:mr-3 file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm file:text-ink"
              />
              <span className="text-xs text-text-secondary">
                Obligatorio: es el respaldo que queda del documento. Hasta 8 MB. El documento anterior queda en el
                historial.
              </span>
            </div>
            <Input
              label="Número del documento (opcional)"
              value={renovando.numeroDocumento}
              maxLength={100}
              onChange={(e) => setRenovando({ ...renovando, numeroDocumento: e.target.value })}
            />
            <Input
              label="Entidad emisora (opcional)"
              value={renovando.entidadEmisora}
              maxLength={150}
              onChange={(e) => setRenovando({ ...renovando, entidadEmisora: e.target.value })}
            />
            <Input
              label="Observaciones (opcional)"
              value={renovando.observaciones}
              maxLength={2000}
              onChange={(e) => setRenovando({ ...renovando, observaciones: e.target.value })}
            />
            {errorRenovacion ? <p className="text-sm text-red-600 dark:text-red-400">{errorRenovacion}</p> : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variante="secundario" onClick={() => setRenovando(null)}>
                Cancelar
              </Button>
              <Button type="submit" cargando={guardandoRenovacion}>
                Guardar
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
