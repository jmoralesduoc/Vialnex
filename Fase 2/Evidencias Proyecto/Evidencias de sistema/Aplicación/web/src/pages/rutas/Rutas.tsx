import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Card, Input, Select, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { fechaIso } from "../../lib/disponibilidad";
import { mensajeDeError, SIN_PERMISO_RUTAS } from "../../lib/erroresApi";
import { etiquetaEstadoOrden, tonoEstadoRuta } from "../../lib/estados";
import { formatearFecha } from "../../lib/formato";
import { agregar, mover } from "../../lib/recorrido";
import { listarOrdenesSinRuta } from "../../services/ordenes.service";
import { listarConductores } from "../../services/personal.service";
import { crearRuta, listarRutas } from "../../services/rutas.service";
import { ETIQUETA_ESTADO_RUTA, type EstadoRuta, type OrdenParaRuta, type Persona, type Ruta } from "../../types";

type FiltroRutas = "abiertas" | EstadoRuta | "todas";

const OPCIONES_FILTRO: { valor: FiltroRutas; etiqueta: string }[] = [
  { valor: "abiertas", etiqueta: "Abiertas (planificadas y en ruta)" },
  { valor: "planificada", etiqueta: ETIQUETA_ESTADO_RUTA.planificada },
  { valor: "en_ruta", etiqueta: ETIQUETA_ESTADO_RUTA.en_ruta },
  { valor: "cerrada", etiqueta: ETIQUETA_ESTADO_RUTA.cerrada },
  { valor: "todas", etiqueta: "Todas" },
];

/** Planificación de rutas contra la API: listado, y una ruta nueva con su recorrido en el orden elegido. */
export function Rutas() {
  const navigate = useNavigate();

  const [rutas, setRutas] = useState<Ruta[]>([]);
  const [rutasAbiertas, setRutasAbiertas] = useState<Ruta[]>([]);
  const [filtro, setFiltro] = useState<FiltroRutas>("abiertas");
  const [fechaFiltro, setFechaFiltro] = useState("");
  const [cargando, setCargando] = useState(true);
  const [errorListado, setErrorListado] = useState<string | null>(null);

  const [conductores, setConductores] = useState<Persona[]>([]);
  const [ordenes, setOrdenes] = useState<OrdenParaRuta[]>([]);
  const [errorPlanificacion, setErrorPlanificacion] = useState<string | null>(null);

  const [fecha, setFecha] = useState(() => fechaIso());
  const [recorrido, setRecorrido] = useState<OrdenParaRuta[]>([]);
  const [creando, setCreando] = useState(false);
  const [errorCrear, setErrorCrear] = useState<string | null>(null);

  const cargarListado = useCallback(async () => {
    try {
      setRutas(
        await listarRutas({
          abiertas: filtro === "abiertas" || undefined,
          estado: filtro !== "abiertas" && filtro !== "todas" ? filtro : undefined,
          fecha: fechaFiltro || undefined,
        }),
      );
      setErrorListado(null);
    } catch (e) {
      setErrorListado(mensajeDeError(e, {}, "No se pudieron cargar las rutas."));
    } finally {
      setCargando(false);
    }
  }, [filtro, fechaFiltro]);

  useEffect(() => {
    cargarListado();
  }, [cargarListado]);

  /** Lo que se necesita para planificar: conductores, órdenes sin ruta y las rutas abiertas. */
  const cargarPlanificacion = useCallback(async () => {
    const problemas: string[] = [];
    const avisar = (texto: string) => (e: unknown) => {
      problemas.push(mensajeDeError(e, {}, texto));
      return [];
    };
    const [listaConductores, listaOrdenes, abiertas] = await Promise.all([
      listarConductores().catch(avisar("No se pudieron cargar los conductores.")),
      listarOrdenesSinRuta().catch(avisar("No se pudieron cargar las órdenes sin ruta.")),
      listarRutas({ abiertas: true }).catch(avisar("No se pudieron cargar las rutas abiertas.")),
    ]);
    setConductores(listaConductores);
    setOrdenes(listaOrdenes);
    setRutasAbiertas(abiertas);
    setErrorPlanificacion(problemas.length > 0 ? problemas.join(" ") : null);
  }, []);

  useEffect(() => {
    cargarPlanificacion();
  }, [cargarPlanificacion]);

  /**
   * El camión sale de las órdenes: es en el que se cargaron en bodega. El conductor es el que tiene ese camión como
   * habitual. Si algo no cuadra solo se avisa; la API es la que decide al crear.
   */
  const camionesDelRecorrido = useMemo(() => {
    const vistos = new Map<number, string>();
    for (const o of recorrido) if (o.vehiculo) vistos.set(o.vehiculo.id, o.vehiculo.patente);
    return [...vistos].map(([id, patente]) => ({ id, patente }));
  }, [recorrido]);
  const camion = camionesDelRecorrido.length === 1 ? camionesDelRecorrido[0] : null;
  const sinCamion = recorrido.filter((o) => !o.vehiculo);
  const conductoresDelCamion = camion
    ? conductores.filter((c) => c.vehiculoHabitual && String(c.vehiculoHabitual.id) === String(camion.id))
    : [];
  // `disponible` lo calcula la API: activo y sin ruta abierta. El valor es `id`, la ficha: es lo que pide `conductor_id`.
  const conductor = conductoresDelCamion.find((c) => c.disponible && c.puedeEntrar) ?? conductoresDelCamion[0] ?? null;
  const camionConRutaAbierta = camion ? rutasAbiertas.find((r) => r.vehiculo.id === camion.id) : undefined;

  const avisos: string[] = [];
  if (sinCamion.length > 0)
    avisos.push(`${sinCamion.map((o) => o.codigo).join(", ")} no ${sinCamion.length === 1 ? "tiene" : "tienen"} camión de carga.`);
  const sinCargaConfirmada = recorrido.filter((o) => o.estado !== "carga_confirmada" && o.estado !== "carga_parcial");
  if (sinCargaConfirmada.length > 0)
    avisos.push(
      `${sinCargaConfirmada.map((o) => o.codigo).join(", ")} todavía no ${sinCargaConfirmada.length === 1 ? "tiene" : "tienen"} la carga confirmada en bodega.`,
    );
  if (camionesDelRecorrido.length > 1)
    avisos.push(`Las órdenes van en camiones distintos (${camionesDelRecorrido.map((c) => c.patente).join(", ")}); una ruta usa un solo camión.`);
  if (camionConRutaAbierta) avisos.push(`${camion?.patente} ya tiene la ruta abierta ${camionConRutaAbierta.codigo}.`);
  if (camion && !conductor) avisos.push(`${camion.patente} no tiene un conductor asignado.`);
  else if (conductor && !conductor.disponible) avisos.push(`${conductor.nombre} ya tiene una ruta abierta.`);
  else if (conductor && !conductor.puedeEntrar) avisos.push(`${conductor.nombre} no puede entrar a la app.`);

  const enRecorrido = new Set(recorrido.map((o) => o.id));
  const porAgregar = ordenes.filter((o) => !enRecorrido.has(o.id));

  async function crear() {
    setErrorCrear(null);
    if (!fecha || recorrido.length === 0) {
      setErrorCrear("Elige la fecha y agrega al menos una orden.");
      return;
    }
    if (!camion || !conductor) {
      setErrorCrear("La ruta necesita un solo camión con su conductor asignado.");
      return;
    }
    setCreando(true);
    try {
      const ruta = await crearRuta({
        fecha,
        vehiculo_id: camion.id,
        conductor_id: Number(conductor.id),
        ordenes: recorrido.map((o) => o.id),
      });
      navigate(`/rutas/${ruta.id}`);
    } catch (e) {
      setErrorCrear(mensajeDeError(e, SIN_PERMISO_RUTAS, "No se pudo crear la ruta."));
      // Otra pantalla pudo haber tomado una orden o al conductor mientras tanto.
      await cargarPlanificacion();
    } finally {
      setCreando(false);
    }
  }

  const columnasRutas: ColumnaTabla<Ruta>[] = [
    {
      encabezado: "Ruta",
      className: "whitespace-nowrap",
      render: (r) => (
        <Link to={`/rutas/${r.id}`} className="font-medium text-link">
          {r.codigo}
        </Link>
      ),
    },
    { encabezado: "Fecha", className: "whitespace-nowrap", render: (r) => (r.fecha ? formatearFecha(r.fecha) : "—") },
    { encabezado: "Camión", render: (r) => r.vehiculo.patente },
    { encabezado: "Conductor", render: (r) => r.conductor?.nombre ?? "Sin conductor" },
    {
      encabezado: "Estado",
      render: (r) => <StatusChip texto={ETIQUETA_ESTADO_RUTA[r.estado] ?? r.estado} tono={tonoEstadoRuta(r.estado)} />,
    },
    // «Con resultado» y no «entregadas»: una parada resuelta puede ser una entrega fallida.
    { encabezado: "Paradas con resultado", className: "whitespace-nowrap", render: (r) => `${r.resueltas} de ${r.paradas}` },
  ];

  const columnasOrdenes: ColumnaTabla<OrdenParaRuta>[] = [
    { encabezado: "Orden", className: "whitespace-nowrap font-medium", render: (o) => o.codigo },
    { encabezado: "Cliente", render: (o) => o.cliente || "—" },
    { encabezado: "Comuna", render: (o) => o.comuna || "—" },
    { encabezado: "Bultos", render: (o) => o.bultos },
    { encabezado: "Camión", className: "whitespace-nowrap", render: (o) => o.vehiculo?.patente ?? "—" },
    { encabezado: "Estado", render: (o) => etiquetaEstadoOrden(o.estado) },
    {
      encabezado: "",
      className: "text-right",
      render: (o) => (
        <Button variante="secundario" onClick={() => setRecorrido((r) => agregar(r, o, (a, b) => a.id === b.id))}>
          Agregar al recorrido
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-ink">Rutas</h1>

      <Card
        titulo="Rutas"
        acciones={
          <div className="flex flex-wrap items-end gap-3">
            <Select
              label="Mostrar"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value as FiltroRutas)}
              opciones={OPCIONES_FILTRO}
            />
            <Input label="Fecha" type="date" value={fechaFiltro} onChange={(e) => setFechaFiltro(e.target.value)} />
          </div>
        }
      >
        {errorListado ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{errorListado}</p> : null}
        {cargando ? (
          <p className="text-sm text-text-secondary">Cargando...</p>
        ) : (
          <Table columnas={columnasRutas} filas={rutas} obtenerLlave={(r) => String(r.id)} vacioMensaje="No hay rutas con este filtro." />
        )}
      </Card>

      <Card titulo="Nueva ruta">
        {errorPlanificacion ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{errorPlanificacion}</p> : null}
        <div className="grid gap-4 md:grid-cols-3">
          <Input label="Fecha" type="date" requerido value={fecha} onChange={(e) => setFecha(e.target.value)} />
          <div>
            <p className="text-sm font-medium text-ink">Camión</p>
            <p className="mt-2 text-sm text-text-secondary">{camion ? camion.patente : "Según las órdenes del recorrido"}</p>
          </div>
          <div>
            <p className="text-sm font-medium text-ink">Conductor</p>
            <p className="mt-2 text-sm text-text-secondary">{conductor ? conductor.nombre : "El asignado al camión"}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-text-secondary">
          El camión es el que se usó al cargar las órdenes en bodega, y el conductor es el que tiene asignado ese camión.
        </p>
        {avisos.length > 0 ? (
          <ul className="mt-2 list-disc pl-5 text-sm text-amber-700 dark:text-amber-300">
            {avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        ) : null}

        <h3 className="mt-5 text-sm font-semibold text-ink">Recorrido</h3>
        <p className="text-xs text-text-secondary">
          El orden de esta lista es el orden de las paradas. Ordénalo antes de crear la ruta.
        </p>
        {recorrido.length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">Agrega órdenes desde la lista de abajo.</p>
        ) : (
          <ol className="mt-2 divide-y divide-border rounded-lg border border-border">
            {recorrido.map((o, indice) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="text-ink">
                  <span className="mr-2 font-semibold">{indice + 1}.</span>
                  {o.codigo} · {o.cliente || "—"} · {o.comuna || "—"} · {o.bultos} bulto(s)
                </span>
                <span className="flex gap-1">
                  <Button
                    variante="fantasma"
                    aria-label={`Subir ${o.codigo}`}
                    disabled={indice === 0}
                    onClick={() => setRecorrido((r) => mover(r, indice, -1))}
                  >
                    ↑
                  </Button>
                  <Button
                    variante="fantasma"
                    aria-label={`Bajar ${o.codigo}`}
                    disabled={indice === recorrido.length - 1}
                    onClick={() => setRecorrido((r) => mover(r, indice, 1))}
                  >
                    ↓
                  </Button>
                  <Button variante="fantasma" onClick={() => setRecorrido((r) => r.filter((x) => x.id !== o.id))}>
                    Quitar
                  </Button>
                </span>
              </li>
            ))}
          </ol>
        )}

        {errorCrear ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{errorCrear}</p> : null}
        <div className="mt-4">
          <Button onClick={crear} cargando={creando}>
            Crear ruta{recorrido.length > 0 ? ` con ${recorrido.length} ${recorrido.length === 1 ? "orden" : "órdenes"}` : ""}
          </Button>
        </div>
      </Card>

      <Card titulo={`Órdenes sin ruta (${porAgregar.length})`}>
        <Table
          columnas={columnasOrdenes}
          filas={porAgregar}
          obtenerLlave={(o) => String(o.id)}
          vacioMensaje="No hay órdenes esperando ruta."
        />
      </Card>
    </div>
  );
}
