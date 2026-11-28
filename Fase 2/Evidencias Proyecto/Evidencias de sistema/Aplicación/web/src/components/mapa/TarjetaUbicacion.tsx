import { lazy, Suspense } from "react";
import type { OrigenUbicacion } from "../../services/ubicacion.service";
import type { UbicacionCamion } from "../../types";
import { Card } from "../ui";

// Leaflet pesa bastante y solo lo usan estas pantallas: se descarga cuando se abre una.
const MapaCamiones = lazy(() => import("./MapaCamiones").then((m) => ({ default: m.MapaCamiones })));

interface TarjetaUbicacionProps {
  ubicaciones: UbicacionCamion[];
  origen: OrigenUbicacion;
  cargado: boolean;
  fallo: boolean;
  rutas?: Record<string, string>;
  alto?: string;
  /** Qué decir cuando no hay ningún camión que mostrar. */
  vacioMensaje: string;
}

export const ROTULO_ORIGEN: Record<OrigenUbicacion, string> = {
  api: "GPS de los conductores",
  sin_api: "Sin GPS todavía: no hay posiciones",
  prueba: "Prueba: posición de un celular",
};

export function TarjetaUbicacion({ ubicaciones, origen, cargado, fallo, rutas, alto, vacioMensaje }: TarjetaUbicacionProps) {
  return (
    <Card
      titulo="Ubicación en vivo"
      acciones={<span className="text-xs font-semibold text-amber-700 dark:text-amber-300">{ROTULO_ORIGEN[origen]}</span>}
    >
      {!cargado ? (
        <p className="text-sm text-text-secondary">Cargando...</p>
      ) : ubicaciones.length === 0 ? (
        <p className="text-sm text-text-secondary">
          {fallo ? "No se pudo cargar la ubicación de los camiones." : vacioMensaje}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <Suspense fallback={<p className="text-sm text-text-secondary">Cargando mapa...</p>}>
            <MapaCamiones ubicaciones={ubicaciones} rutas={rutas} alto={alto} />
          </Suspense>
          {fallo ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              No se pudo actualizar: se muestra la última posición conocida.
            </p>
          ) : null}
        </div>
      )}
    </Card>
  );
}
