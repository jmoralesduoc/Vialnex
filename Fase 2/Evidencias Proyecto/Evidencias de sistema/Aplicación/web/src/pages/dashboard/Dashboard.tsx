import { useMemo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { MarcaActualizacion } from "../../components/MarcaActualizacion";
import { Anillo, Button, Card, Columnas, Dona, Icono, Medidor, type NombreIcono, type SegmentoDona } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useRefrescoAutomatico } from "../../hooks/useRefrescoAutomatico";
import { mensajeDeError } from "../../lib/erroresApi";
import {
  avanceEntregas,
  avanceRutas,
  cierresPorDia,
  facturacionPorZona,
  facturacionTotal,
  pedidosPorEstado,
  totalBultos,
  ventasSinOrden,
} from "../../lib/dashboard";
import { contarPorEstado, documentosPendientes } from "../../lib/flota";
import { formatearCLP, formatearFecha } from "../../lib/formato";
import { listarCamiones } from "../../services/flota.service";
import { listarCamionesOperacion, obtenerResumenMonitoreo } from "../../services/monitoreo.service";
import { listarRutas } from "../../services/rutas.service";
import { listarVentas } from "../../services/ventas.service";
import type { Camion, CamionOperacion, ResumenMonitoreo, Ruta, Venta } from "../../types";

interface Datos {
  ventas: Venta[];
  rutas: Ruta[];
  cerradas: Ruta[];
  camiones: Camion[];
  operacion: CamionOperacion[];
  resumen: ResumenMonitoreo;
}

interface Indicador {
  etiqueta: string;
  valor: string;
  detalle: string;
  icono: NombreIcono;
  /** Gráfico chico a la derecha de la cifra. */
  grafico?: ReactNode;
  /** La cifra pide atención (p. ej. documentos vencidos). */
  alerta?: boolean;
  /** Módulo al que lleva el indicador. */
  to: string;
  /** Id del módulo de `to`: sin acceso a él, el indicador se muestra pero no es un enlace. */
  modulo: string;
}

/** Color de cada estado de venta en la dona; un estado nuevo de la API va en gris. */
const COLOR_ESTADO_VENTA: Record<string, string> = {
  registrada: "var(--color-urgente)",
  confirmada: "var(--color-primary)",
  anulada: "var(--color-grafico-neutro)",
};

/** Días del gráfico de cierres en el dashboard. */
const DIAS_CIERRES = 14;

function TarjetaIndicador({ indicador, enlace }: { indicador: Indicador; enlace: boolean }) {
  return (
    <Card
      className={`group relative h-full overflow-hidden transition-all duration-300 ${
        enlace ? "hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-[0_8px_30px_-12px_var(--color-primary)]" : ""
      }`}
    >
      {/* Brillo de fondo: solo decoración. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full blur-2xl transition-opacity duration-300 ${
          indicador.alerta ? "bg-urgente/15" : "bg-primary/10"
        } ${enlace ? "group-hover:opacity-100" : ""} opacity-70`}
      />
      <div className="relative flex items-center gap-2">
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${
            indicador.alerta ? "bg-urgente/15 text-urgente" : "bg-primary/10 text-primary"
          }`}
        >
          <Icono nombre={indicador.icono} tamano={18} />
        </span>
        <p className="flex-1 text-sm text-text-secondary">{indicador.etiqueta}</p>
        {enlace ? <span className="text-text-secondary opacity-0 transition-opacity group-hover:opacity-100">→</span> : null}
      </div>
      <div className="relative mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-escala-24 font-semibold leading-tight tabular-nums text-ink">{indicador.valor}</p>
          <p className="mt-1 text-xs text-text-secondary">{indicador.detalle}</p>
        </div>
        {indicador.grafico}
      </div>
    </Card>
  );
}

interface DashboardProps {
  /** «operativo» es el mismo tablero sin nada de facturación. */
  variante: "general" | "operativo";
}

async function cargarDashboard(): Promise<Datos> {
  const [ventas, rutas, cerradas, camiones, operacion, resumen] = await Promise.all([
    listarVentas(),
    listarRutas({ abiertas: true }),
    listarRutas({ estado: "cerrada" }),
    listarCamiones(),
    listarCamionesOperacion(),
    obtenerResumenMonitoreo(),
  ]);
  return { ventas, rutas, cerradas, camiones, operacion, resumen };
}

export function Dashboard({ variante }: DashboardProps) {
  const { sesion } = useAuth();
  const general = variante === "general";
  // Se refresca solo (ver `MS_REFRESCO_AUTOMATICO`). Si un refresco falla, quedan los datos anteriores.
  const { datos, error, actualizadoEn, actualizando, refrescar } = useRefrescoAutomatico(cargarDashboard);
  const mensajeError = error ? mensajeDeError(error, {}, "No se pudo cargar el dashboard.") : "";

  const puedeAbrir = (indicador: Indicador) => sesion?.usuario.modulos.includes(indicador.modulo) ?? false;

  const rutaCerradas = general ? "/dashboard/rutas-cerradas" : "/dashboard/operativo/rutas-cerradas";
  const moduloDashboard = general ? "dashboard" : "dashboard-operativo";
  const cierres = useMemo(() => (datos ? cierresPorDia(datos.cerradas, DIAS_CIERRES) : []), [datos]);

  const indicadores = useMemo<Indicador[]>(() => {
    if (!datos) return [];
    const conteoFlota = contarPorEstado(datos.camiones, datos.rutas);
    const pendientes = documentosPendientes(datos.camiones).length;
    const sinOrden = ventasSinOrden(datos.ventas);
    const bultos = totalBultos(datos.operacion);
    const semana = cierres.slice(-7);
    const cerradasSemana = semana.reduce((suma, d) => suma + d.valor, 0);
    const cerradasHoy = semana.at(-1)?.valor ?? 0;
    const facturacion: Indicador[] = general
      ? [
          {
            etiqueta: "Facturación",
            valor: formatearCLP(facturacionTotal(datos.ventas)),
            detalle: `${datos.ventas.length} ${datos.ventas.length === 1 ? "venta registrada" : "ventas registradas"}`,
            icono: "moneda",
            to: "/ventas",
            modulo: "ventas",
          },
        ]
      : [];
    return [
      ...facturacion,
      {
        etiqueta: "Ventas sin orden",
        valor: String(sinOrden),
        detalle: "Esperan su orden de transporte",
        icono: "carro",
        grafico: <Anillo valor={sinOrden} tope={datos.ventas.length} tamano={60} grosor={6} descripcion={`${sinOrden} de ${datos.ventas.length} ventas sin orden`} />,
        to: "/ordenes",
        modulo: "ordenes",
      },
      {
        etiqueta: "Camiones en ruta",
        valor: `${conteoFlota.en_ruta} de ${datos.camiones.length}`,
        detalle: `${conteoFlota.no_disponible} ${conteoFlota.no_disponible === 1 ? "no disponible" : "no disponibles"}`,
        icono: "camion",
        grafico: (
          <Anillo
            valor={conteoFlota.en_ruta}
            tope={datos.camiones.length}
            tamano={60}
            grosor={6}
            descripcion={`${conteoFlota.en_ruta} de ${datos.camiones.length} camiones en ruta`}
          />
        ),
        to: "/monitoreo",
        modulo: "monitoreo",
      },
      {
        etiqueta: "Bultos en paradas entregadas",
        valor: String(datos.resumen.bultosEntregados),
        detalle: `${datos.resumen.entregasFallidas} ${datos.resumen.entregasFallidas === 1 ? "entrega fallida" : "entregas fallidas"} hoy`,
        icono: "caja",
        grafico: (
          <Anillo
            valor={bultos.entregados}
            tope={bultos.totales}
            tamano={60}
            grosor={6}
            descripcion={`${bultos.entregados} de ${bultos.totales} bultos cargados ya entregados`}
          />
        ),
        to: "/monitoreo",
        modulo: "monitoreo",
      },
      {
        etiqueta: "Rutas cerradas",
        valor: String(cerradasSemana),
        detalle: `Últimos 7 días · ${cerradasHoy} hoy`,
        icono: "bandera",
        grafico: (
          <div className="w-24">
            <Columnas filas={semana} alto={40} destacarUltima globo={(f) => `${formatearFecha(f.clave)}: ${f.valor}`} />
          </div>
        ),
        to: rutaCerradas,
        modulo: moduloDashboard,
      },
      {
        etiqueta: "Documentos de camiones",
        valor: String(pendientes),
        detalle: pendientes === 1 ? "Vencido o por vencer" : "Vencidos o por vencer",
        icono: "documento",
        alerta: pendientes > 0,
        to: "/mantenimiento",
        modulo: "mantenimiento",
      },
    ];
  }, [datos, general, cierres, rutaCerradas, moduloDashboard]);

  const segmentosVentas = useMemo<SegmentoDona[]>(
    () =>
      datos
        ? pedidosPorEstado(datos.ventas).map((f) => ({
            clave: f.clave,
            etiqueta: f.etiqueta,
            valor: f.valor,
            color: COLOR_ESTADO_VENTA[f.clave] ?? "var(--color-text-secondary)",
          }))
        : [],
    [datos],
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">{general ? "Dashboard general" : "Dashboard operativo"}</h1>
          <p className="text-sm text-text-secondary">
            {general
              ? "Resumen de la operación: ventas, rutas, flota y entregas."
              : "Resumen de la operación: pedidos, rutas, flota y entregas. No incluye facturación."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <MarcaActualizacion actualizadoEn={actualizadoEn} fallo={datos ? mensajeError : ""} />
          <Button variante="secundario" onClick={refrescar} disabled={actualizando}>
            {actualizando ? "Actualizando..." : "Actualizar"}
          </Button>
        </div>
      </div>

      {!datos ? (
        mensajeError ? (
          <Card>
            <p className="text-sm text-red-600 dark:text-red-400">{mensajeError}</p>
          </Card>
        ) : (
          <p className="text-sm text-text-secondary">Cargando...</p>
        )
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {indicadores.map((indicador) =>
              puedeAbrir(indicador) ? (
                <Link key={indicador.etiqueta} to={indicador.to} className="rounded-xl focus-visible:outline-2 focus-visible:outline-primary">
                  <TarjetaIndicador indicador={indicador} enlace />
                </Link>
              ) : (
                <div key={indicador.etiqueta}>
                  <TarjetaIndicador indicador={indicador} enlace={false} />
                </div>
              ),
            )}
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card titulo="Ventas por estado">
              <Dona segmentos={segmentosVentas} unidad="ventas" vacioMensaje="Todavía no hay ventas registradas." />
            </Card>

            {general ? (
              <Card titulo="Facturación por zona">
                <FilasMedidor
                  filas={facturacionPorZona(datos.ventas).map((f, _, todas) => ({
                    clave: f.clave,
                    etiqueta: f.etiqueta,
                    valor: f.valor,
                    tope: Math.max(...todas.map((t) => t.valor)),
                    texto: formatearCLP(f.valor),
                  }))}
                  vacioMensaje="Todavía no hay ventas registradas."
                />
              </Card>
            ) : null}

            <Card titulo="Rutas abiertas: paradas con resultado">
              <FilasMedidor
                filas={avanceRutas(datos.rutas).map((f) => ({ ...f, tope: f.tope ?? 0, texto: `${f.valor} / ${f.tope ?? 0}` }))}
                vacioMensaje="No hay rutas abiertas."
              />
            </Card>

            <Card titulo="Avance de entregas por camión (bultos)">
              {avanceEntregas(datos.operacion).length === 0 ? (
                <p className="text-sm text-text-secondary">No hay camiones con carga.</p>
              ) : (
                <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
                  {avanceEntregas(datos.operacion).map((f) => {
                    const [patente, ...resto] = f.etiqueta.split(" · ");
                    return (
                      <li key={f.clave} className="flex flex-col items-center gap-2 text-center">
                        <Anillo valor={f.valor} tope={f.tope ?? 0} tamano={84} grosor={7} descripcion={`${f.etiqueta}: ${f.valor} de ${f.tope} bultos`} />
                        <div className="min-w-0 max-w-full">
                          <p className="text-sm font-medium tabular-nums text-ink">{patente}</p>
                          <p className="truncate text-xs text-text-secondary">{resto.join(" · ")}</p>
                          <p className="text-xs tabular-nums text-text-secondary">
                            {f.valor} / {f.tope} bultos
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card
              titulo={`Rutas cerradas · últimos ${DIAS_CIERRES} días`}
              className={general ? "xl:col-span-2" : ""}
              acciones={
                <Link to={rutaCerradas} className="text-sm font-medium text-link">
                  Ver la lista →
                </Link>
              }
            >
              <Columnas
                filas={cierres}
                alto={130}
                destacarUltima
                globo={(f) => `${formatearFecha(f.clave)}: ${f.valor} ${f.valor === 1 ? "ruta cerrada" : "rutas cerradas"}`}
                etiqueta={(f) => f.clave.slice(8)}
              />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

interface FilaMedidor {
  clave: string;
  etiqueta: string;
  valor: number;
  tope: number;
  texto: string;
}

function FilasMedidor({ filas, vacioMensaje }: { filas: FilaMedidor[]; vacioMensaje: string }) {
  if (filas.length === 0) return <p className="text-sm text-text-secondary">{vacioMensaje}</p>;
  return (
    <ul className="flex flex-col gap-4">
      {filas.map((f) => (
        <li key={f.clave}>
          <Medidor etiqueta={f.etiqueta} valor={f.valor} tope={f.tope} texto={f.texto} />
        </li>
      ))}
    </ul>
  );
}
