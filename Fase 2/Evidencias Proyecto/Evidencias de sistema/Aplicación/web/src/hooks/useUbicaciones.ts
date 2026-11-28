import { useEffect, useState } from "react";
import { listarUbicaciones, type OrigenUbicacion } from "../services/ubicacion.service";
import type { UbicacionCamion } from "../types";

/** Cada cuánto se pide la posición de los camiones mientras la pantalla está abierta. */
export const MS_ACTUALIZACION = 2_000;

/** Última posición de cada camión con ruta abierta, actualizada sola. Una falla conserva lo último que se vio. */
export function useUbicaciones() {
  const [ubicaciones, setUbicaciones] = useState<UbicacionCamion[]>([]);
  const [origen, setOrigen] = useState<OrigenUbicacion>("sin_api");
  const [cargado, setCargado] = useState(false);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vigente = true;
    const actualizar = () => {
      // Una pestaña en segundo plano no necesita consultar.
      if (document.hidden) return;
      listarUbicaciones()
        .then((resultado) => {
          if (!vigente) return;
          setUbicaciones(resultado.ubicaciones);
          setOrigen(resultado.origen);
          setFallo(false);
        })
        .catch(() => vigente && setFallo(true))
        .finally(() => vigente && setCargado(true));
    };
    actualizar();
    const intervalo = setInterval(actualizar, MS_ACTUALIZACION);
    return () => {
      vigente = false;
      clearInterval(intervalo);
    };
  }, []);

  return { ubicaciones, origen, cargado, fallo };
}
