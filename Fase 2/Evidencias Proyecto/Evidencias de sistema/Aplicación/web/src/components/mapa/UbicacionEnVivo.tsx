import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { MS_ACTUALIZACION } from "../../hooks/useUbicaciones";
import {
  armarFilasUbicacion,
  contarPorEstado,
  ETIQUETA_ESTADO_FLOTA,
  filtrarFilas,
  ORDEN_ESTADO_FLOTA,
  textoUltimaSenal,
  type EstadoFlota,
  type FilaUbicacion,
} from "../../lib/ubicacion";
import { obtenerRuta } from "../../services/rutas.service";
import type { OrigenUbicacion } from "../../services/ubicacion.service";
import type { CamionOperacion, DetalleRuta, Ruta, UbicacionCamion } from "../../types";
import { BarrasHorizontales, Card, Icono, StatusChip } from "../ui";
import type { TonoChip } from "../ui/StatusChip";
import { ROTULO_ORIGEN } from "./TarjetaUbicacion";

// Leaflet pesa bastante y solo lo usan estas pantallas: se descarga cuando se abre una.
const MapaCamiones = lazy(() => import("./MapaCamiones").then((m) => ({ default: m.MapaCamiones })));

const ALTO_MAPA = "520px";

const TONO_ESTADO: Record<EstadoFlota, TonoChip> = {
  en_ruta: "info",
  sin_senal: "advertencia",
  entregado: "exito",
  en_bodega: "neutro",
};

type Filtro = EstadoFlota | "todos";

interface UbicacionEnVivoProps {
  ubicaciones: UbicacionCamion[];
  origen: OrigenUbicacion;
  cargado: boolean;
  fallo: boolean;
  /** Avance de cada camión (Monitoreo). */
  camiones: CamionOperacion[];
  /** Rutas abiertas de la API: de ahí salen el conductor y el enlace al detalle. */
  rutas: Ruta[];
}

/** Ubicación de los camiones con su lista, filtros, buscador y ficha del camión elegido, sobre el mismo mapa de Leaflet. */
export function UbicacionEnVivo({ ubicaciones, origen, cargado, fallo, camiones, rutas }: UbicacionEnVivoProps) {
  const { sesion } = useAuth();
  const puedeVerRutas = sesion?.usuario.modulos.includes("rutas") ?? false;
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<DetalleRuta | null>(null);

  const filas = useMemo(
    () => armarFilasUbicacion(camiones, ubicaciones, rutas, new Date()),
    [camiones, ubicaciones, rutas],
  );
  const cuenta = useMemo(() => contarPorEstado(filas), [filas]);
  const visibles = useMemo(() => filtrarFilas(filas, filtro, busqueda), [filas, filtro, busqueda]);
  const ubicacionesVisibles = useMemo(
    () => visibles.flatMap((f) => (f.ubicacion ? [f.ubicacion] : [])),
    [visibles],
  );
  const elegida = visibles.find((f) => f.patente === seleccionada) ?? null;

  // La próxima parada sale del detalle de la ruta; solo se pide para el camión elegido.
  const rutaId = elegida?.ruta?.id ?? null;
  useEffect(() => {
    if (rutaId === null) return;
    let vigente = true;
    obtenerRuta(rutaId)
      .then((d) => vigente && setDetalle(d))
      .catch(() => vigente && setDetalle(null));
    return () => {
      vigente = false;
    };
  }, [rutaId]);
  const detalleVigente = detalle && detalle.id === rutaId ? detalle : null;

  const filtros: { valor: Filtro; etiqueta: string; cuantos: number }[] = [
    { valor: "todos", etiqueta: "Todos", cuantos: filas.length },
    ...ORDEN_ESTADO_FLOTA.filter((e) => e !== "entregado").map((e) => ({
      valor: e,
      etiqueta: ETIQUETA_ESTADO_FLOTA[e],
      cuantos: cuenta[e],
    })),
  ];

  return (
    <Card
      titulo="Ubicación en vivo"
      acciones={<span className="text-xs font-semibold text-amber-700 dark:text-amber-300">{ROTULO_ORIGEN[origen]}</span>}
    >
      {!cargado ? (
        <p className="text-sm text-text-secondary">Cargando...</p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar camiones por estado">
            {filtros.map((f) => {
              const activo = filtro === f.valor;
              return (
                <button
                  key={f.valor}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setFiltro(f.valor)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta ${
                    activo ? "border-asfalto bg-asfalto text-white" : "border-border bg-surface text-ink hover:bg-bg"
                  }`}
                >
                  {f.etiqueta} · {f.cuantos}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
            <ul
              aria-label="Camiones"
              className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1 lg:max-h-[520px]"
            >
              {visibles.length === 0 ? (
                <li className="text-sm text-text-secondary">Ningún camión coincide con el filtro.</li>
              ) : (
                visibles.map((fila) => (
                  <li key={fila.patente}>
                    <FilaCamion
                      fila={fila}
                      activa={fila.patente === seleccionada}
                      onElegir={() => setSeleccionada(fila.patente === seleccionada ? null : fila.patente)}
                    />
                  </li>
                ))
              )}
            </ul>

            <div className="relative min-w-0">
              <Suspense fallback={<p className="text-sm text-text-secondary">Cargando mapa...</p>}>
                <MapaCamiones
                  ubicaciones={ubicacionesVisibles}
                  alto={ALTO_MAPA}
                  seleccionada={elegida?.patente ?? null}
                  onSeleccionar={setSeleccionada}
                  conGlobo={false}
                  posicionZoom="bottomright"
                />
              </Suspense>

              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar patente o conductor"
                aria-label="Buscar patente o conductor"
                className="absolute left-3 top-3 z-10 w-56 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink shadow outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />

              {ubicacionesVisibles.length === 0 ? (
                <p className="pointer-events-none absolute inset-x-0 top-1/2 z-10 mx-auto w-fit max-w-[80%] -translate-y-1/2 rounded-lg bg-surface/90 px-3 py-2 text-center text-sm text-text-secondary shadow">
                  {fallo
                    ? "No se pudo cargar la ubicación de los camiones."
                    : "Ningún camión de esta lista tiene ubicación todavía."}
                </p>
              ) : null}

              {elegida ? (
                <FichaCamion
                  fila={elegida}
                  detalle={detalleVigente}
                  puedeVerRutas={puedeVerRutas}
                  onCerrar={() => setSeleccionada(null)}
                />
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-5 rounded border border-ruta bg-asfalto" /> En ruta
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-5 rounded border border-amber-600 bg-amber-100" /> Sin señal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-5 rounded bg-asfalto outline outline-2 outline-ruta" /> Seleccionado
            </span>
            <span className="ml-auto">Se actualiza cada {MS_ACTUALIZACION / 1000} s</span>
          </div>
          {fallo && ubicacionesVisibles.length > 0 ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              No se pudo actualizar: se muestra la última posición conocida.
            </p>
          ) : null}
        </div>
      )}
    </Card>
  );
}

function FilaCamion({ fila, activa, onElegir }: { fila: FilaUbicacion; activa: boolean; onElegir: () => void }) {
  const conductor = fila.ruta?.conductor?.nombre;
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onElegir}
      className={`flex w-full flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta ${
        activa ? "border-ruta bg-ruta/10" : "border-border bg-surface hover:bg-bg"
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold text-ink">{fila.patente}</span>
        <StatusChip texto={ETIQUETA_ESTADO_FLOTA[fila.estado]} tono={TONO_ESTADO[fila.estado]} />
      </span>
      {conductor || fila.rutaNombre ? (
        <span className="truncate text-xs text-text-secondary">
          {[conductor, fila.rutaNombre].filter(Boolean).join(" · ")}
        </span>
      ) : null}
      {fila.total ? (
        <span className="flex items-center gap-2">
          <span className="h-1.5 flex-1 rounded-full bg-bg">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, ((fila.entregados ?? 0) / fila.total) * 100)}%` }}
            />
          </span>
          <span className="text-xs tabular-nums text-text-secondary">
            {fila.entregados ?? 0}/{fila.total}
          </span>
        </span>
      ) : null}
      <span className="text-xs text-text-secondary">
        {fila.ubicacion ? `Última señal: ${textoUltimaSenal(fila.ubicacion, new Date())}` : "Sin ubicación todavía"}
      </span>
    </button>
  );
}

function FichaCamion({
  fila,
  detalle,
  puedeVerRutas,
  onCerrar,
}: {
  fila: FilaUbicacion;
  detalle: DetalleRuta | null;
  puedeVerRutas: boolean;
  onCerrar: () => void;
}) {
  const ahora = new Date();
  const conductor = fila.ruta?.conductor?.nombre;
  const proxima = detalle?.paradas.find((p) => !p.resuelta);
  const velocidad = fila.ubicacion?.velocidadKmh;

  return (
    <section
      aria-label={`Ficha de ${fila.patente}`}
      className="z-10 mt-3 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 text-sm shadow-lg lg:absolute lg:right-3 lg:top-3 lg:mt-0 lg:w-72"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">{fila.patente}</span>
            <StatusChip texto={ETIQUETA_ESTADO_FLOTA[fila.estado]} tono={TONO_ESTADO[fila.estado]} />
          </div>
          {conductor || fila.rutaNombre ? (
            <p className="truncate text-xs text-text-secondary">
              {[conductor, fila.rutaNombre].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar ficha"
          className="p-1 text-text-secondary hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ruta"
        >
          <Icono nombre="equis" tamano={16} />
        </button>
      </div>

      {fila.total ? (
        <BarrasHorizontales
          filas={[{ clave: "entregas", etiqueta: "Entregas", valor: fila.entregados ?? 0, tope: fila.total }]}
          formatearValor={(f) => `${f.valor} de ${f.tope}`}
        />
      ) : null}

      {fila.observaciones.length > 0 ? (
        <ul className="list-disc pl-5 text-amber-700 dark:text-amber-300">
          {fila.observaciones.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      ) : null}

      <div>
        <p className="text-xs text-text-secondary">Próxima parada</p>
        <p className="text-ink">
          {proxima
            ? `#${proxima.secuencia} · ${[proxima.direccion, proxima.comuna].filter(Boolean).join(", ") || proxima.orden.codigo}`
            : "—"}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-xs text-text-secondary">Velocidad</dt>
          <dd className="text-ink">{velocidad === null || velocidad === undefined ? "—" : `${Math.round(velocidad)} km/h`}</dd>
        </div>
        <div>
          <dt className="text-xs text-text-secondary">Última señal</dt>
          <dd className="text-ink">{fila.ubicacion ? textoUltimaSenal(fila.ubicacion, ahora) : "Sin señal"}</dd>
        </div>
      </dl>

      {fila.ruta && puedeVerRutas ? (
        <Link
          to={`/rutas/${fila.ruta.id}`}
          className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Ver ruta completa
        </Link>
      ) : null}
    </section>
  );
}
