import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card, FiltrosResumen, Input, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { useAuth } from "../../hooks/useAuth";
import { mensajeDeError } from "../../lib/erroresApi";
import {
  coincideConFiltroFlota,
  contarFlota,
  estadoOperativo,
  opcionesFiltroFlota,
  type FiltroFlota,
  tonoEstadoCamion,
} from "../../lib/flota";
import { listarCamiones } from "../../services/flota.service";
import { listarRutas } from "../../services/rutas.service";
import { ETIQUETA_ESTADO_CAMION, type Camion, type EstadoCamion, type Ruta } from "../../types";

/** Punto de color junto a la patente: el estado se reconoce de lejos. */
const PUNTO_ESTADO: Record<EstadoCamion, string> = {
  en_ruta: "bg-ruta",
  en_bodega: "bg-text-secondary/40",
  no_disponible: "bg-urgente",
};

function capacidad(c: Camion): string {
  const partes = [c.capacidadKg ? `${c.capacidadKg} kg` : null, c.capacidadM3 ? `${c.capacidadM3} m³` : null].filter(Boolean);
  return partes.length > 0 ? partes.join(" · ") : "—";
}

/**
 * Los camiones vienen de la API (`GET /v2/vehiculos`). Aquí solo se ven: capacidad, estado y ruta abierta. El proveedor
 * y los documentos se editan en «Disponibilidad y documentos»; el conductor lo liga cada ruta.
 */
export function Flota() {
  const { sesion } = useAuth();
  const puedeVerFicha = sesion?.usuario.modulos.includes("zoom-camiones") ?? false;
  const [camiones, setCamiones] = useState<Camion[]>([]);
  const [rutas, setRutas] = useState<Ruta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [texto, setTexto] = useState("");
  const [filtro, setFiltro] = useState<FiltroFlota>("");

  useEffect(() => {
    Promise.all([listarCamiones(), listarRutas({ abiertas: true })])
      .then(([listaCamiones, listaRutas]) => {
        setCamiones(listaCamiones);
        setRutas(listaRutas);
        setErrorCarga("");
      })
      .catch((e) => setErrorCarga(mensajeDeError(e, {}, "No se pudo cargar la flota.")))
      .finally(() => setCargando(false));
  }, []);

  // Los documentos vencidos se ven en «Disponibilidad y documentos»: aquí no hay columna que los explique.
  const opciones = useMemo(
    () => opcionesFiltroFlota(contarFlota(camiones, rutas)).filter((o) => o.valor !== "vencidos"),
    [camiones, rutas],
  );
  const rutaAbierta = (c: Camion) => rutas.find((r) => String(r.vehiculo.id) === c.id);

  const columnasCamiones: ColumnaTabla<Camion>[] = [
    {
      encabezado: "Camión",
      render: (c) => {
        // La API arma «patente · marca · modelo»: la patente va en negrita y el resto debajo.
        const [, ...marcaModelo] = c.etiqueta.split(" · ");
        const estado = estadoOperativo(c, rutas);
        return (
          <span className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${PUNTO_ESTADO[estado]}`}
            />
            <span className="flex flex-col">
              {puedeVerFicha ? (
                <Link to={`/zoom-camiones/${c.id}`} className="font-display font-bold tracking-wide text-link hover:underline">
                  {c.patente}
                </Link>
              ) : (
                <span className="font-display font-bold tracking-wide">{c.patente}</span>
              )}
              {marcaModelo.length > 0 ? (
                <span className="text-xs text-text-secondary">{marcaModelo.join(" · ")}</span>
              ) : null}
            </span>
          </span>
        );
      },
    },
    { encabezado: "Capacidad", className: "whitespace-nowrap", render: capacidad },
    {
      encabezado: "Estado",
      render: (c) => {
        const estado = estadoOperativo(c, rutas);
        return (
          <span className="flex flex-col gap-1">
            <span>
              <StatusChip texto={ETIQUETA_ESTADO_CAMION[estado]} tono={tonoEstadoCamion(estado)} />
            </span>
            {c.estadoApi !== "operativo" ? (
              <span className="text-xs text-text-secondary">En la base: {c.estadoApi.replace(/_/g, " ")}</span>
            ) : null}
          </span>
        );
      },
    },
    {
      encabezado: "Ruta abierta",
      render: (c) => {
        const ruta = rutaAbierta(c);
        return ruta ? (
          <span className="flex flex-col">
            <Link to={`/rutas/${ruta.id}`} className="text-link hover:underline">
              {ruta.codigo}
            </Link>
            <span className="text-xs text-text-secondary">{ruta.conductor?.nombre ?? "Sin conductor"}</span>
          </span>
        ) : (
          <span className="text-text-secondary/70">—</span>
        );
      },
    },
  ];

  const camionesVisibles = camiones.filter((c) => {
    if (!coincideConFiltroFlota(c, rutas, filtro)) return false;
    const buscado = texto.trim().toLowerCase().replace(/\s+/g, "");
    return !buscado || c.etiqueta.toLowerCase().replace(/\s+/g, "").includes(buscado);
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Gestión de flota</h1>
        <p className="text-sm text-text-secondary">
          Los camiones, su capacidad y su estado vienen del sistema. Los conductores se ven en Personal y cada ruta dice
          quién maneja qué camión. El proveedor y los documentos se ven y se editan en Disponibilidad y documentos.
        </p>
      </div>

      {cargando ? (
        <p className="text-sm text-text-secondary">Cargando...</p>
      ) : errorCarga ? (
        <Card>
          <p className="text-sm text-red-600 dark:text-red-400">{errorCarga}</p>
        </Card>
      ) : (
        <>
          <FiltrosResumen nombre="Filtrar por estado" opciones={opciones} valor={filtro} valorTodos="" onCambiar={setFiltro} />

          <div className="max-w-md">
            <Input
              label="Buscar por patente, marca o modelo"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Patente, marca o modelo"
            />
          </div>

          <Table
            columnas={columnasCamiones}
            filas={camionesVisibles}
            obtenerLlave={(c) => c.id}
            vacioMensaje={camiones.length === 0 ? "No hay camiones registrados." : "Ningún camión coincide con la búsqueda."}
          />
        </>
      )}
    </div>
  );
}
