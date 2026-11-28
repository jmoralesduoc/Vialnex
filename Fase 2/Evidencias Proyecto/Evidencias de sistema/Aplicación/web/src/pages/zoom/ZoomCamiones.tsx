import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card, Input, StatusChip } from "../../components/ui";
import { tonoEstadoCamion } from "../../lib/flota";
import { armarFicha, filtrarCamiones, type FichaCamion } from "../../lib/zoom";
import { listarIndisponibilidades } from "../../services/disponibilidad.service";
import { listarCamiones } from "../../services/flota.service";
import { listarCamionesOperacion } from "../../services/monitoreo.service";
import { listarProveedores } from "../../services/proveedores.service";
import { listarRutas } from "../../services/rutas.service";
import {
  ETIQUETA_ESTADO_CAMION,
  type Camion,
  type EstadoCamion,
  type Indisponibilidad,
  type CamionOperacion,
  type Proveedor,
  type Ruta,
} from "../../types";

/** Borde izquierdo de la tarjeta: el estado se reconoce de lejos. */
const BORDE_ESTADO: Record<EstadoCamion, string> = {
  en_ruta: "border-l-ruta",
  en_bodega: "border-l-text-secondary/40",
  no_disponible: "border-l-urgente",
};

interface Datos {
  camiones: Camion[];
  rutas: Ruta[];
  operacion: CamionOperacion[];
  indisponibilidades: Indisponibilidad[];
  proveedores: Proveedor[];
}

export function ZoomCamiones() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState("");

  useEffect(() => {
    Promise.all([
      listarCamiones(),
      listarRutas(),
      listarCamionesOperacion(),
      listarIndisponibilidades(),
      listarProveedores(),
    ])
      .then(([camiones, rutas, operacion, indisponibilidades, proveedores]) =>
        setDatos({ camiones, rutas, operacion, indisponibilidades, proveedores }),
      )
      .catch((e) => setError(e instanceof Error ? e.message : "No se pudo cargar la flota."));
  }, []);

  const fichas = useMemo<FichaCamion[]>(() => {
    if (!datos) return [];
    return filtrarCamiones(datos.camiones, datos.proveedores, datos.rutas, { texto, estado: "" }).map((camion) =>
      armarFicha(camion, datos),
    );
  }, [datos, texto]);

  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-2xl">
        <h1 className="text-xl font-semibold text-ink">Zoom de camiones</h1>
        <p className="text-sm text-text-secondary">
          Elige un camión para ver todo en una sola ficha: su estado, conductor, ruta, entregas, documentos,
          proveedor e historial. Aquí solo se ve lo de hoy: conductor y ruta.
        </p>
      </div>

      {error ? (
        <Card>
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </Card>
      ) : !datos ? (
        <p className="text-sm text-text-secondary">Cargando...</p>
      ) : (
        <>
          <div className="max-w-md">
            <Input
              label="Buscar por patente, marca o modelo"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Patente, marca o modelo"
            />
          </div>

          {fichas.length === 0 ? (
            <Card>
              <p className="text-sm text-text-secondary">Ningún camión coincide con la búsqueda.</p>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {fichas.map((ficha) => {
                // La API arma «patente · marca · modelo»: la patente va grande y el resto debajo.
                const [, ...marcaModelo] = ficha.camion.etiqueta.split(" · ");
                return (
                  <Link key={ficha.camion.id} to={`/zoom-camiones/${ficha.camion.id}`} aria-label={`Ver ficha de ${ficha.camion.patente}`}>
                    <Card className={`h-full border-l-4 transition-shadow hover:shadow-md ${BORDE_ESTADO[ficha.estado]}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-display text-xl font-bold tracking-wide text-ink tabular-nums">
                            {ficha.camion.patente}
                          </p>
                          {marcaModelo.length > 0 ? (
                            <p className="truncate text-sm text-ink">{marcaModelo.join(" · ")}</p>
                          ) : null}
                        </div>
                        <StatusChip texto={ETIQUETA_ESTADO_CAMION[ficha.estado]} tono={tonoEstadoCamion(ficha.estado)} />
                      </div>
                      {ficha.conductor || ficha.rutaActual ? (
                        <dl className="mt-4 grid gap-2 text-sm">
                          {ficha.conductor ? (
                            <div className="flex justify-between gap-3">
                              <dt className="text-text-secondary">Conductor</dt>
                              <dd className="text-right text-ink">{ficha.conductor.nombre}</dd>
                            </div>
                          ) : null}
                          {ficha.rutaActual ? (
                            <div className="flex justify-between gap-3">
                              <dt className="text-text-secondary">Ruta</dt>
                              <dd className="text-right text-ink">
                                {`${ficha.rutaActual.codigo} · ${ficha.rutaActual.resueltas}/${ficha.rutaActual.paradas} paradas con resultado`}
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                      ) : (
                        <p className="mt-4 text-sm text-text-secondary">Sin conductor ni ruta abierta.</p>
                      )}
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
