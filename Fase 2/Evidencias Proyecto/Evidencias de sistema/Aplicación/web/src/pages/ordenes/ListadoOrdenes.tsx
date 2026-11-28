import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ETAPAS_FLUJO,
  cargaPorBodeguero,
  estaEnBodega,
  etapaDeOrden,
  opcionesDeAsignacion,
  ordenarVentasDespacho,
  ventaTienePlazoEncima,
} from "../../lib/bodega";
import { ofrecerCancelacion } from "../../lib/cancelacionOrden";
import { fechaIso } from "../../lib/disponibilidad";
import { mensajeDeError } from "../../lib/erroresApi";
import { ESTADOS_ORDEN, etiquetaEstadoOrden } from "../../lib/estados";
import { folioDeVenta, formatearCLP, formatearFecha, formatearFechaHora, formatearVentana } from "../../lib/formato";
import { useAuth } from "../../hooks/useAuth";
import { listarBodegueros } from "../../services/bodegueros.service";
import { asignarBodeguero, generarOrden, listarOrdenes } from "../../services/ordenes.service";
import { listarVentasSinOrden } from "../../services/ventas.service";
import type { Bodeguero, OrdenCreada, OrdenTransporte, Venta } from "../../types";
import { EtiquetasOrden } from "./EtiquetasOrden";
import { ModalCancelarOrden } from "./ModalCancelarOrden";

function BarraEtapasOrden({ estado, sinAsignar }: { estado: string; sinAsignar: boolean }) {
  const { etapa, urgente, cancelada } = etapaDeOrden(estado);
  const mostrarUrgente = urgente || sinAsignar;

  return (
    <div className="flex items-center gap-2.5">
      <div
        className="flex items-center gap-1"
        role="img"
        aria-label={`Etapa: ${etiquetaEstadoOrden(estado)}`}
        title={ETAPAS_FLUJO.join(" / ")}
      >
        {ETAPAS_FLUJO.map((nombre, indice) => {
          const posicion = indice + 1;
          const esActual = !cancelada && posicion === etapa;
          const esPasada = !cancelada && posicion < etapa;
          let colorSegmento = "bg-border";
          if (esActual) {
            colorSegmento = mostrarUrgente ? "bg-urgente" : "bg-ruta";
          } else if (esPasada) {
            colorSegmento = "bg-ruta/35";
          }
          return <span key={nombre} className={`h-2 w-4 ${colorSegmento}`} />;
        })}
      </div>
      <span
        className={`text-[13px] whitespace-nowrap ${
          mostrarUrgente ? "font-semibold text-urgente" : cancelada ? "text-text-secondary line-through" : "text-ink"
        }`}
      >
        {etiquetaEstadoOrden(estado)}
      </span>
    </div>
  );
}

type ColumnaVentas = "venta" | "cliente" | "comuna" | "despacho" | "ventana" | "neto";
type FiltroPlazo = "todas" | "atrasadas" | "con_plazo" | "hoy" | "proximas" | "sin_fecha";

const FILTROS_PLAZO: { valor: FiltroPlazo; etiqueta: string }[] = [
  { valor: "todas", etiqueta: "Todas" },
  { valor: "atrasadas", etiqueta: "Atrasadas" },
  { valor: "con_plazo", etiqueta: "Plazo encima" },
  { valor: "hoy", etiqueta: "Hoy" },
  { valor: "proximas", etiqueta: "Próximas" },
  { valor: "sin_fecha", etiqueta: "Sin fecha" },
];

function nombreCliente(v: Venta): string {
  return v.cliente.nombre || v.destinatario || "";
}

function pasaFiltroPlazo(v: Venta, filtro: FiltroPlazo, hoyIso: string): boolean {
  switch (filtro) {
    case "atrasadas":
      return Boolean(v.fechaDespacho && v.fechaDespacho < hoyIso);
    case "con_plazo":
      return ventaTienePlazoEncima(v, hoyIso);
    case "hoy":
      return v.fechaDespacho === hoyIso;
    case "proximas":
      return Boolean(v.fechaDespacho && v.fechaDespacho > hoyIso);
    case "sin_fecha":
      return !v.fechaDespacho;
    default:
      return true;
  }
}

/** Compara dos ventas por una columna; las vacías van siempre al final. */
function compararVentas(a: Venta, b: Venta, columna: ColumnaVentas): number {
  const texto = (x: string | null | undefined, y: string | null | undefined) => {
    if (!x && !y) return 0;
    if (!x) return 1;
    if (!y) return -1;
    return x.localeCompare(y, "es", { sensitivity: "base", numeric: true });
  };
  switch (columna) {
    case "venta":
      return a.id - b.id;
    case "cliente":
      return texto(nombreCliente(a), nombreCliente(b));
    case "comuna":
      return texto(a.comuna, b.comuna);
    case "despacho":
      return texto(a.fechaDespacho, b.fechaDespacho);
    case "ventana":
      return texto(a.ventanaDesde, b.ventanaDesde) || texto(a.ventanaHasta, b.ventanaHasta);
    case "neto":
      return (a.neto ?? 0) - (b.neto ?? 0);
  }
}

function BotonFiltro({
  activo,
  onClick,
  children,
  deshabilitado = false,
  etiqueta,
}: {
  activo: boolean;
  onClick: () => void;
  children: ReactNode;
  deshabilitado?: boolean;
  /** Si se pasa, el botón es de navegación (sin estado presionado) y lleva este nombre accesible. */
  etiqueta?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={etiqueta ? undefined : activo}
      aria-label={etiqueta}
      onClick={onClick}
      disabled={deshabilitado}
      className={`border px-2.5 py-1 text-[13px] whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta disabled:cursor-not-allowed disabled:opacity-40 ${
        activo
          ? "border-ruta bg-ruta font-semibold text-white"
          : "border-border text-text-secondary hover:border-ruta hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function EncabezadoOrdenable({
  columna,
  etiqueta,
  orden,
  onOrdenar,
  alineacion = "left",
}: {
  columna: ColumnaVentas;
  etiqueta: string;
  orden: { columna: ColumnaVentas; asc: boolean };
  onOrdenar: (columna: ColumnaVentas) => void;
  alineacion?: "left" | "right";
}) {
  const activa = orden.columna === columna;
  return (
    <th
      className={`px-3 py-2 sm:px-4 ${alineacion === "right" ? "text-right" : ""}`}
      aria-sort={activa ? (orden.asc ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onOrdenar(columna)}
        className={`inline-flex items-center gap-1 font-semibold hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta ${
          activa ? "text-ink" : ""
        }`}
      >
        {etiqueta}
        <span aria-hidden="true" className={activa ? "text-ruta" : "opacity-40"}>
          {activa ? (orden.asc ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

/** Despacho: ventas que esperan orden, órdenes generadas y a quién le toca cargarlas. Todo se lee de la API. */
export function ListadoOrdenes() {
  // Lo deja el detalle de una orden que ya no existe (por ejemplo, al generar su reposición).
  const avisoEntrada = (useLocation().state as { aviso?: string } | null)?.aviso ?? null;
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [ordenes, setOrdenes] = useState<OrdenTransporte[]>([]);
  const [bodegueros, setBodegueros] = useState<Bodeguero[]>([]);
  const [filtroEstado, setFiltroEstado] = useState("");
  const [cargando, setCargando] = useState(true);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [creada, setCreada] = useState<OrdenCreada | null>(null);

  // Conserva la foto completa de órdenes cuando no hay filtro activo, para que la franja superior no cambie al filtrar la tabla.
  const todasLasOrdenesRef = useRef<OrdenTransporte[]>([]);

  const cargarDatos = useCallback(async () => {
    setErrorCarga(null);
    const problemas: string[] = [];
    const [listaVentas, listaOrdenes, listaBodegueros] = await Promise.all([
      listarVentasSinOrden().catch((e: unknown) => {
        problemas.push(mensajeDeError(e, {}, "No se pudieron cargar las ventas pendientes de orden."));
        return [];
      }),
      listarOrdenes({ estado: filtroEstado || undefined }).catch((e: unknown) => {
        problemas.push(mensajeDeError(e, {}, "No se pudieron cargar las órdenes."));
        return [];
      }),
      listarBodegueros().catch((e: unknown) => {
        problemas.push(`No se pudo cargar la lista de bodegueros: ${mensajeDeError(e)}`);
        return [];
      }),
    ]);
    setVentas(listaVentas);
    setOrdenes(listaOrdenes);
    if (!filtroEstado) {
      todasLasOrdenesRef.current = listaOrdenes;
    }
    setBodegueros(listaBodegueros);
    if (problemas.length > 0) setErrorCarga(problemas.join(" "));
    setCargando(false);
  }, [filtroEstado]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  async function manejarGenerarOrden(venta: Venta) {
    setError(null);
    setCreada(null);
    setProcesandoId(`venta-${venta.id}`);
    try {
      setCreada(await generarOrden(venta.id));
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudo generar la orden."));
    } finally {
      setProcesandoId(null);
      // También después de un 409 (ya tenía orden): la lista cambió en la base.
      await cargarDatos();
    }
  }

  const { sesion } = useAuth();
  const roles = sesion?.usuario.roles ?? [];
  const [porCancelar, setPorCancelar] = useState<{ id: number; codigo: string } | null>(null);

  async function manejarAsignarBodeguero(orden: OrdenTransporte, usuarioId: string) {
    setError(null);
    setProcesandoId(`orden-${orden.id}`);
    try {
      await asignarBodeguero(orden.id, usuarioId || null);
    } catch (e) {
      // Si no es despacho ni administración, la API responde 403 con su motivo: se muestra tal cual.
      setError(mensajeDeError(e, {}, "No se pudo asignar el bodeguero."));
    } finally {
      setProcesandoId(null);
      await cargarDatos();
    }
  }

  const hoyIso = useMemo(() => fechaIso(), []);
  const [busqueda, setBusqueda] = useState("");
  const [filtroPlazo, setFiltroPlazo] = useState<FiltroPlazo>("todas");
  const [filtroComuna, setFiltroComuna] = useState("");
  const [ordenVentas, setOrdenVentas] = useState<{ columna: ColumnaVentas; asc: boolean }>({
    columna: "despacho",
    asc: true,
  });

  function alternarOrden(columna: ColumnaVentas) {
    setOrdenVentas((actual) =>
      actual.columna === columna ? { columna, asc: !actual.asc } : { columna, asc: true },
    );
  }

  const comunas = useMemo(
    () =>
      [...new Set(ventas.map((v) => v.comuna).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "es", { sensitivity: "base" }),
      ),
    [ventas],
  );

  const conteoPlazo = useMemo(() => {
    const conteo = {} as Record<FiltroPlazo, number>;
    for (const f of FILTROS_PLAZO) conteo[f.valor] = ventas.filter((v) => pasaFiltroPlazo(v, f.valor, hoyIso)).length;
    return conteo;
  }, [ventas, hoyIso]);

  const ventasOrdenadas = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase("es");
    const filtradas = ventas.filter((v) => {
      if (!pasaFiltroPlazo(v, filtroPlazo, hoyIso)) return false;
      if (filtroComuna && v.comuna !== filtroComuna) return false;
      if (!termino) return true;
      return [folioDeVenta(v), String(v.id), nombreCliente(v), v.comuna, v.zona]
        .join(" ")
        .toLocaleLowerCase("es")
        .includes(termino);
    });
    // Base: orden de despacho (fecha + ventana); la columna elegida manda y el resto desempata.
    const base = ordenarVentasDespacho(filtradas);
    const { columna, asc } = ordenVentas;
    const indice = new Map(base.map((v, i) => [v.id, i]));
    return base.sort((a, b) => {
      const r = compararVentas(a, b, columna);
      return (asc ? r : -r) || indice.get(a.id)! - indice.get(b.id)!;
    });
  }, [ventas, busqueda, filtroPlazo, filtroComuna, ordenVentas, hoyIso]);

  const [porPagina, setPorPagina] = useState(25);
  const [pagina, setPagina] = useState(1);

  // Cualquier cambio de filtro, orden o tamaño vuelve a la primera página.
  useEffect(() => {
    setPagina(1);
  }, [busqueda, filtroPlazo, filtroComuna, ordenVentas, porPagina]);

  const totalPaginas = Math.max(1, Math.ceil(ventasOrdenadas.length / porPagina));
  // Si la lista se achica (p. ej. tras generar una orden), no quedar en una página vacía.
  const paginaActual = Math.min(pagina, totalPaginas);
  const inicioPagina = (paginaActual - 1) * porPagina;
  const ventasPagina = ventasOrdenadas.slice(inicioPagina, inicioPagina + porPagina);

  const hayFiltros = busqueda.trim() !== "" || filtroPlazo !== "todas" || filtroComuna !== "";
  function limpiarFiltros() {
    setBusqueda("");
    setFiltroPlazo("todas");
    setFiltroComuna("");
  }

  const baseOrdenesDia = !filtroEstado || todasLasOrdenesRef.current.length === 0 ? ordenes : todasLasOrdenesRef.current;
  const cargas = useMemo(() => cargaPorBodeguero(bodegueros, baseOrdenesDia), [bodegueros, baseOrdenesDia]);

  const resumenDia = useMemo(() => {
    const enBodega = baseOrdenesDia.filter((o) => o.estado === "en_bodega");
    const enRuta = baseOrdenesDia.filter((o) => o.estado === "en_ruta");
    const camionesEnRuta = new Set(
      enRuta.map((o) => (o.vehiculoCarga ? `v-${o.vehiculoCarga.id}` : o.rutaCodigo ? `r-${o.rutaCodigo}` : `o-${o.id}`)),
    ).size;
    const ventasUrgentes = ventas.filter((v) => ventaTienePlazoEncima(v, hoyIso)).length;
    const ordenesSinBodeguero = enBodega.filter((o) => !o.asignadaA).length;
    return {
      ventasSinOrden: ventas.length,
      ordenesEnBodega: enBodega.length,
      camionesEnRuta,
      conPlazoOSinAsignar: ventasUrgentes + ordenesSinBodeguero,
      ventasUrgentes,
      ordenesSinBodeguero,
    };
  }, [baseOrdenesDia, ventas, hoyIso]);

  return (
    <div className="flex flex-col gap-6">
      {avisoEntrada ? (
        <p role="status" className="text-sm text-red-600 dark:text-red-400">
          {avisoEntrada}
        </p>
      ) : null}
      {/* Franja de operación sobre asfalto: dice en qué está el día */}
      <section
        aria-label="Estado del día en despacho"
        className="bg-asfalto px-4 py-5 text-white sm:px-6"
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
          <div>
            <p className="font-display text-[32px] font-extrabold leading-none tabular-nums sm:text-[48px]">
              {cargando ? "—" : resumenDia.ventasSinOrden}
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-white/75">
              ventas
              <span className="block">sin orden</span>
            </p>
          </div>

          <div>
            <p className="font-display text-[32px] font-extrabold leading-none tabular-nums sm:text-[48px]">
              {cargando ? "—" : resumenDia.ordenesEnBodega}
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-white/75">
              órdenes
              <span className="block">en bodega</span>
            </p>
          </div>

          <div>
            <p className="font-display text-[32px] font-extrabold leading-none tabular-nums sm:text-[48px]">
              {cargando ? "—" : resumenDia.camionesEnRuta}
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-white/75">
              camiones
              <span className="block">en ruta</span>
            </p>
          </div>

          <div>
            <p
              className={`font-display text-[32px] font-extrabold leading-none tabular-nums sm:text-[48px] ${
                !cargando && resumenDia.conPlazoOSinAsignar > 0 ? "text-[#F08C4B]" : "text-white"
              }`}
            >
              {cargando ? "—" : resumenDia.conPlazoOSinAsignar}
            </p>
            <p
              className={`mt-1.5 text-[13px] leading-snug ${
                !cargando && resumenDia.conPlazoOSinAsignar > 0 ? "font-medium text-[#F08C4B]" : "text-white/75"
              }`}
            >
              con plazo encima
              <span className="block">
                o sin bodeguero{!cargando && resumenDia.conPlazoOSinAsignar > 0 ? " ◄" : ""}
              </span>
            </p>
          </div>
        </div>
      </section>

      {error ? (
        <p role="alert" className="border-l-4 border-urgente bg-tiza px-4 py-3 text-[15px] font-medium text-ink">
          {error}
        </p>
      ) : null}
      {errorCarga ? (
        <p role="alert" className="border-l-4 border-urgente bg-tiza px-4 py-3 text-[15px] font-medium text-ink">
          {errorCarga}
        </p>
      ) : null}

      {/* Tarjeta reservada para cuando hay una sola cosa en foco: la orden recién generada */}
      {creada ? (
        <section
          aria-label={`Orden ${creada.codigo} generada`}
          className="border border-border bg-tiza p-5"
        >
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
            <h2 className="font-display text-[18px] font-bold text-ink tabular-nums">
              Orden {creada.codigo} generada
            </h2>
            <Link
              to={`/ordenes/${creada.id}`}
              className="text-[15px] font-medium text-link underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
            >
              Ver la orden
            </Link>
          </div>
          <p className="mb-4 text-[15px] text-text-secondary tabular-nums">
            {creada.guia ? `Guía ${creada.guia}, ` : ""}
            {creada.posiciones} {creada.posiciones === 1 ? "posición" : "posiciones"}. Imprime las etiquetas: son las
            que escanea bodega.
          </p>
          <EtiquetasOrden codigoOrden={creada.codigo} guia={creada.guia} etiquetas={creada.codigos} />
        </section>
      ) : null}

      {/* Lista densa de ventas sin orden, ordenada por fecha de despacho y ventana horaria */}
      <section aria-labelledby="titulo-esperan-orden" className="border border-border bg-tiza">
        <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id="titulo-esperan-orden" className="font-display text-[18px] font-bold text-ink">
            Esperan orden de transporte
          </h2>
          <span className="text-[13px] text-text-secondary tabular-nums">
            {hayFiltros ? `${ventasOrdenadas.length} de ${ventas.length}` : ventas.length}{" "}
            {ventas.length === 1 ? "venta" : "ventas"}
          </span>
        </div>

        {!cargando && ventas.length > 0 ? (
          <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar folio, cliente o comuna"
                aria-label="Buscar ventas sin orden"
                className="w-full border border-border bg-tiza px-2.5 py-1 text-[13px] text-ink outline-none placeholder:text-text-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ruta sm:w-64"
              />
              {hayFiltros ? (
                <button
                  type="button"
                  onClick={limpiarFiltros}
                  className="text-[13px] font-medium text-link underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
                >
                  Limpiar filtros
                </button>
              ) : null}
            </div>

            <div role="group" aria-label="Filtrar por fecha de despacho" className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[13px] text-text-secondary">Despacho:</span>
              {FILTROS_PLAZO.filter((f) => f.valor === "todas" || conteoPlazo[f.valor] > 0 || filtroPlazo === f.valor).map(
                (f) => (
                  <BotonFiltro key={f.valor} activo={filtroPlazo === f.valor} onClick={() => setFiltroPlazo(f.valor)}>
                    {f.etiqueta} <span className="tabular-nums opacity-75">{conteoPlazo[f.valor]}</span>
                  </BotonFiltro>
                ),
              )}
            </div>

            {comunas.length > 1 ? (
              <div role="group" aria-label="Filtrar por comuna" className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[13px] text-text-secondary">Comuna:</span>
                <BotonFiltro activo={filtroComuna === ""} onClick={() => setFiltroComuna("")}>
                  Todas
                </BotonFiltro>
                {comunas.map((c) => (
                  <BotonFiltro
                    key={c}
                    activo={filtroComuna === c}
                    onClick={() => setFiltroComuna(filtroComuna === c ? "" : c)}
                  >
                    {c}{" "}
                    <span className="tabular-nums opacity-75">{ventas.filter((v) => v.comuna === c).length}</span>
                  </BotonFiltro>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {cargando ? (
          <p className="px-4 py-4 text-[15px] text-text-secondary">Cargando...</p>
        ) : ventas.length === 0 ? (
          <p className="px-4 py-5 text-[15px] text-text-secondary">
            No hay ventas pendientes de generar orden.
          </p>
        ) : ventasOrdenadas.length === 0 ? (
          <p className="px-4 py-5 text-[15px] text-text-secondary">Ninguna venta coincide con los filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-[15px]">
              <thead>
                <tr className="border-b border-border bg-papel text-left text-[13px] font-semibold text-text-secondary">
                  <EncabezadoOrdenable columna="venta" etiqueta="Venta" orden={ordenVentas} onOrdenar={alternarOrden} />
                  <EncabezadoOrdenable columna="cliente" etiqueta="Cliente" orden={ordenVentas} onOrdenar={alternarOrden} />
                  <EncabezadoOrdenable columna="comuna" etiqueta="Comuna" orden={ordenVentas} onOrdenar={alternarOrden} />
                  <EncabezadoOrdenable columna="despacho" etiqueta="Despacho" orden={ordenVentas} onOrdenar={alternarOrden} />
                  <EncabezadoOrdenable columna="ventana" etiqueta="Ventana" orden={ordenVentas} onOrdenar={alternarOrden} />
                  <EncabezadoOrdenable
                    columna="neto"
                    etiqueta="Neto"
                    orden={ordenVentas}
                    onOrdenar={alternarOrden}
                    alineacion="right"
                  />
                  <th className="px-3 py-2 text-right sm:px-4">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ventasPagina.map((v) => {
                  const folio = folioDeVenta(v);
                  const ventana = formatearVentana(v.ventanaDesde, v.ventanaHasta);
                  const conPlazo = ventaTienePlazoEncima(v, hoyIso);
                  const atrasada = Boolean(v.fechaDespacho && v.fechaDespacho < hoyIso);
                  const generandoEsta = procesandoId === `venta-${v.id}`;

                  return (
                    <tr key={v.id} className="hover:bg-papel/60">
                      <td className="px-3 py-2 whitespace-nowrap sm:px-4">
                        <Link
                          to={`/ventas/${v.id}`}
                          className="font-display font-bold text-link tabular-nums underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
                        >
                          {folio}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-ink sm:px-4">
                        {v.cliente.nombre || v.destinatario || "—"}
                      </td>
                      <td className="px-3 py-2 text-ink sm:px-4">
                        <span>{v.comuna || "—"}</span>
                        {v.zona ? <span className="ml-2 text-[13px] text-text-secondary">{v.zona}</span> : null}
                      </td>
                      <td
                        className={`px-3 py-2 whitespace-nowrap tabular-nums sm:px-4 ${
                          atrasada ? "font-semibold text-urgente" : "text-ink"
                        }`}
                      >
                        {v.fechaDespacho ? formatearFecha(v.fechaDespacho) : "—"}
                      </td>
                      <td
                        className={`px-3 py-2 font-mono text-[13px] whitespace-nowrap tabular-nums sm:px-4 ${
                          conPlazo ? "font-semibold text-urgente" : ventana === "libre" ? "text-text-secondary" : "text-ink"
                        }`}
                      >
                        {ventana}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap text-ink tabular-nums sm:px-4">
                        {formatearCLP(v.neto)}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap sm:px-4">
                        <button
                          type="button"
                          onClick={() => manejarGenerarOrden(v)}
                          disabled={generandoEsta}
                          aria-label={`Generar orden de transporte para ${folio}`}
                          className="inline-flex items-center gap-1.5 bg-ruta px-3 py-1.5 text-[13px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 hover:bg-ruta/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
                        >
                          {generandoEsta ? "Guardando..." : "Generar orden ▸"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!cargando && ventasOrdenadas.length > 0 ? (
          <nav
            aria-label="Paginación de ventas sin orden"
            className="flex flex-col gap-3 border-t border-border px-4 py-3 text-[13px] text-text-secondary sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="tabular-nums">
                Mostrando {inicioPagina + 1}–{inicioPagina + ventasPagina.length} de {ventasOrdenadas.length}
              </span>
              <label className="flex items-center gap-1.5">
                Por página
                <select
                  value={porPagina}
                  onChange={(e) => setPorPagina(Number(e.target.value))}
                  className="border border-border bg-tiza px-2 py-1 text-[13px] text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ruta"
                >
                  {[25, 50, 100, 200, 500].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <BotonFiltro activo={false} onClick={() => setPagina(1)} deshabilitado={paginaActual === 1} etiqueta="Primera página">
                «
              </BotonFiltro>
              <BotonFiltro
                activo={false}
                onClick={() => setPagina(paginaActual - 1)}
                deshabilitado={paginaActual === 1}
                etiqueta="Página anterior"
              >
                ‹ Anterior
              </BotonFiltro>
              <span className="px-2 font-medium text-ink tabular-nums" aria-live="polite">
                Página {paginaActual} de {totalPaginas}
              </span>
              <BotonFiltro
                activo={false}
                onClick={() => setPagina(paginaActual + 1)}
                deshabilitado={paginaActual === totalPaginas}
                etiqueta="Página siguiente"
              >
                Siguiente ›
              </BotonFiltro>
              <BotonFiltro
                activo={false}
                onClick={() => setPagina(totalPaginas)}
                deshabilitado={paginaActual === totalPaginas}
                etiqueta="Última página"
              >
                »
              </BotonFiltro>
            </div>
          </nav>
        ) : null}
      </section>

      {/* Carga por bodeguero: filas compactas con números tabulares */}
      <section aria-labelledby="titulo-carga-bodeguero" className="border border-border bg-tiza">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id="titulo-carga-bodeguero" className="font-display text-[18px] font-bold text-ink">
            Carga por bodeguero
          </h2>
          <p className="text-[13px] text-text-secondary">
            Asigna despacho o administración; mientras la orden siga en bodega se puede cambiar.
          </p>
        </div>

        {cargando ? (
          <p className="px-4 py-4 text-[15px] text-text-secondary">Cargando...</p>
        ) : cargas.length === 0 ? (
          <p className="px-4 py-4 text-[15px] text-text-secondary">
            No hay bodegueros activos. Se crean en Registro de usuarios con el rol de bodega.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-[15px]">
              <thead>
                <tr className="border-b border-border bg-papel text-left text-[13px] font-semibold text-text-secondary">
                  <th className="px-3 py-2 sm:px-4">Bodeguero</th>
                  <th className="px-3 py-2 text-right sm:px-4">Órdenes en bodega</th>
                  <th className="px-3 py-2 text-right sm:px-4">Bultos por cargar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {cargas.map((c) => (
                  <tr key={c.bodeguero.id} className="hover:bg-papel/60">
                    <td className="px-3 py-2 font-medium text-ink sm:px-4">{c.bodeguero.nombre}</td>
                    <td className="px-3 py-2 text-right text-ink tabular-nums sm:px-4">{c.ordenes}</td>
                    <td className="px-3 py-2 text-right text-ink tabular-nums sm:px-4">{c.bultos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Órdenes: filtro como pestañas de texto subrayado y avance como barra de segmentos */}
      <section aria-labelledby="titulo-ordenes" className="border border-border bg-tiza">
        <div className="flex flex-col gap-3 border-b border-border px-4 pt-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 id="titulo-ordenes" className="pb-2 font-display text-[18px] font-bold text-ink">
            Órdenes
          </h2>

          <div
            role="tablist"
            aria-label="Filtrar órdenes por estado"
            className="-mb-px flex flex-wrap gap-x-4 gap-y-1"
          >
            {[
              { valor: "", etiqueta: "Todas" },
              ...ESTADOS_ORDEN.map((estado) => ({ valor: estado, etiqueta: etiquetaEstadoOrden(estado) })),
            ].map((pestana) => {
              const activa = filtroEstado === pestana.valor;
              return (
                <button
                  key={pestana.valor || "todas"}
                  type="button"
                  role="tab"
                  aria-selected={activa}
                  onClick={() => setFiltroEstado(pestana.valor)}
                  className={`border-b-2 pb-2.5 text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta ${
                    activa
                      ? "border-ruta font-semibold text-ink"
                      : "border-transparent text-text-secondary hover:text-ink"
                  }`}
                >
                  {pestana.etiqueta}
                </button>
              );
            })}
          </div>
        </div>

        {cargando ? (
          <p className="px-4 py-4 text-[15px] text-text-secondary">Cargando...</p>
        ) : ordenes.length === 0 ? (
          <p className="px-4 py-5 text-[15px] text-text-secondary">No hay órdenes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-[15px]">
              <thead>
                <tr className="border-b border-border bg-papel text-left text-[13px] font-semibold text-text-secondary">
                  <th className="px-3 py-2 sm:px-4">Orden</th>
                  <th className="px-3 py-2 sm:px-4">Creada</th>
                  <th className="px-3 py-2 sm:px-4">Etapa</th>
                  <th className="px-3 py-2 text-right sm:px-4">Posiciones</th>
                  <th className="px-3 py-2 text-right sm:px-4">Avance</th>
                  <th className="px-3 py-2 sm:px-4">Camión</th>
                  <th className="px-3 py-2 sm:px-4">Bodeguero</th>
                  <th className="px-3 py-2 text-right sm:px-4">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ordenes.map((o) => {
                  const enBodega = estaEnBodega(o);
                  const sinAsignar = enBodega && !o.asignadaA;

                  return (
                    <tr key={o.id} className="hover:bg-papel/60">
                      <td className="px-3 py-2 whitespace-nowrap sm:px-4">
                        <Link
                          to={`/ordenes/${o.id}`}
                          className="font-display font-bold text-link tabular-nums underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
                        >
                          {o.codigo}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-[13px] whitespace-nowrap text-text-secondary tabular-nums sm:px-4">
                        {formatearFechaHora(o.creadaEn)}
                      </td>
                      <td className="px-3 py-2 sm:px-4">
                        <BarraEtapasOrden estado={o.estado} sinAsignar={sinAsignar} />
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap text-ink tabular-nums sm:px-4">
                        {o.avance.cargadas} de {o.avance.posiciones}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap text-ink tabular-nums sm:px-4">
                        {o.avance.porcentaje}%
                      </td>
                      <td className="px-3 py-2 font-display font-bold whitespace-nowrap text-ink tabular-nums sm:px-4">
                        {o.vehiculoCarga?.patente ?? <span className="font-sans font-normal text-text-secondary">—</span>}
                      </td>
                      <td className="px-3 py-2 sm:px-4">
                        {!enBodega ? (
                          o.asignadaA?.nombre ?? <span className="text-text-secondary">—</span>
                        ) : (
                          <select
                            aria-label={`Bodeguero de ${o.codigo}`}
                            value={o.asignadaA?.id ?? ""}
                            disabled={procesandoId === `orden-${o.id}`}
                            onChange={(e) => manejarAsignarBodeguero(o, e.target.value)}
                            className={`border bg-tiza px-2.5 py-1 text-[13px] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ruta disabled:opacity-50 ${
                              sinAsignar ? "border-urgente font-semibold text-urgente" : "border-border text-ink"
                            }`}
                          >
                            <option value="">Sin asignar</option>
                            {opcionesDeAsignacion(
                              // El asignado actual puede no estar en la lista (p. ej. si no se pudo leer usuarios).
                              o.asignadaA && !bodegueros.some((b) => b.id === o.asignadaA!.id)
                                ? [...bodegueros, { id: o.asignadaA.id, nombre: o.asignadaA.nombre, activo: true }]
                                : bodegueros,
                              o.asignadaA?.id ?? null,
                            ).map((b) => (
                              <option key={b.valor} value={b.valor}>
                                {b.etiqueta}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap sm:px-4">
                        {ofrecerCancelacion(o, roles) ? (
                          <button
                            type="button"
                            onClick={() => setPorCancelar({ id: o.id, codigo: o.codigo })}
                            className="border border-border px-2.5 py-1 text-[13px] text-text-secondary hover:border-urgente hover:text-urgente focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ruta"
                          >
                            Cancelar
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ModalCancelarOrden
        orden={porCancelar}
        onCerrar={() => setPorCancelar(null)}
        onCancelada={() => {
          setPorCancelar(null);
          cargarDatos();
        }}
      />
    </div>
  );
}
