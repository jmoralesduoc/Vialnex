import { MarcaActualizacion } from "../../components/MarcaActualizacion";
import { Card } from "../../components/ui";
import { UbicacionEnVivo } from "../../components/mapa/UbicacionEnVivo";
import { useRefrescoAutomatico } from "../../hooks/useRefrescoAutomatico";
import { useUbicaciones } from "../../hooks/useUbicaciones";
import { mensajeDeError } from "../../lib/erroresApi";
import { listarRutas } from "../../services/rutas.service";
import { listarCamionesOperacion, listarCierreDelDia, obtenerResumenMonitoreo } from "../../services/monitoreo.service";
import { CierreDelDia } from "./CierreDelDia";

interface Tarjeta {
  etiqueta: string;
  valor: number;
}

async function cargarMonitoreo() {
  const [resumen, camiones, rutasDelDia, rutas] = await Promise.all([
    obtenerResumenMonitoreo(),
    listarCamionesOperacion(),
    listarCierreDelDia(),
    // Para el conductor y el enlace al detalle de cada camión; si falla, la lista se arma igual, sin esos datos.
    listarRutas({ abiertas: true }).catch(() => []),
  ]);
  return { resumen, camiones, rutasDelDia, rutas };
}

export function Monitoreo() {
  // Se refresca solo (ver `MS_REFRESCO_AUTOMATICO`). Si un refresco falla, quedan los datos anteriores.
  const { datos, error, actualizadoEn, refrescar } = useRefrescoAutomatico(cargarMonitoreo);
  const { ubicaciones, origen, cargado: ubicacionesCargadas, fallo: falloUbicacion } = useUbicaciones();
  const mensajeError = error ? mensajeDeError(error, {}, "No se pudo cargar el monitoreo.") : "";
  const resumen = datos?.resumen;

  const tarjetas: Tarjeta[] = resumen
    ? [
        { etiqueta: "Camiones en ruta", valor: resumen.camionesEnRuta },
        { etiqueta: "Bultos en paradas entregadas", valor: resumen.bultosEntregados },
        { etiqueta: "Entregas fallidas", valor: resumen.entregasFallidas },
        { etiqueta: "Sobre el punto de equilibrio", valor: resumen.camionesSobreEquilibrio },
        { etiqueta: "Camiones en bodega", valor: resumen.camionesEnBodega },
      ]
    : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink">Monitoreo y cierre</h1>
        <MarcaActualizacion actualizadoEn={actualizadoEn} fallo={datos ? mensajeError : ""} />
      </div>

      {!datos ? (
        mensajeError ? (
          <p className="text-sm text-red-600 dark:text-red-400">{mensajeError}</p>
        ) : (
          <p className="text-sm text-text-secondary">Cargando...</p>
        )
      ) : (
        <>
          {resumen?.camionesEnRuta === 0 ? (
            <p className="text-sm text-text-secondary">No hay camiones en ruta en este momento.</p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {tarjetas.map((tarjeta) => (
              <Card key={tarjeta.etiqueta}>
                <p className="text-2xl font-semibold text-ink">{tarjeta.valor}</p>
                <p className="mt-1 text-xs text-text-secondary">{tarjeta.etiqueta}</p>
              </Card>
            ))}
          </div>

          <CierreDelDia rutas={datos.rutasDelDia} camiones={datos.camiones} onCerrada={refrescar} />

          <UbicacionEnVivo
            ubicaciones={ubicaciones}
            origen={origen}
            cargado={ubicacionesCargadas}
            fallo={falloUbicacion}
            camiones={datos.camiones}
            rutas={datos.rutas}
          />
        </>
      )}
    </div>
  );
}
