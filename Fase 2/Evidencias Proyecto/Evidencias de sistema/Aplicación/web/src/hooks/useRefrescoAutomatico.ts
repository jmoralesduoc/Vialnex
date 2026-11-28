import { useCallback, useEffect, useRef, useState } from "react";
import { MS_REFRESCO_AUTOMATICO, tocaRefrescoAlVolver, tocaRefrescoPorIntervalo } from "../lib/refresco";

export interface Refresco<T> {
  /** Lo último que cargó bien. Un refresco que falla no lo borra. */
  datos: T | null;
  /** Error del último intento, o `null` si salió bien. Con `datos`, la pantalla sigue mostrando los anteriores. */
  error: unknown;
  /** Cuándo cargó bien por última vez (ms desde epoch). */
  actualizadoEn: number | null;
  /** Hay un refresco en vuelo (también la primera carga). */
  actualizando: boolean;
  /** Refresca ahora, salvo que ya haya uno en vuelo. Para el botón «Actualizar». */
  refrescar: () => void;
}

/**
 * Carga al montar y vuelve a cargar cada `MS_REFRESCO_AUTOMATICO`, solo con la pestaña visible. Nunca encima dos
 * cargas, y al volver a la pestaña refresca de inmediato. «Cargando…» es cosa de la pantalla: con `datos === null`
 * es la primera carga; después, los datos se reemplazan en su lugar.
 */
export function useRefrescoAutomatico<T>(cargar: () => Promise<T>): Refresco<T> {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [actualizadoEn, setActualizadoEn] = useState<number | null>(null);
  const [actualizando, setActualizando] = useState(false);

  const cargarActual = useRef(cargar);
  const enVuelo = useRef(false);
  const ultimoInicio = useRef<number | null>(null);
  const montado = useRef(false);

  useEffect(() => {
    cargarActual.current = cargar;
  }, [cargar]);

  const refrescar = useCallback(() => {
    if (enVuelo.current) return;
    enVuelo.current = true;
    ultimoInicio.current = Date.now();
    setActualizando(true);
    cargarActual
      .current()
      .then((nuevos) => {
        if (!montado.current) return;
        setDatos(nuevos);
        setError(null);
        setActualizadoEn(Date.now());
      })
      .catch((e: unknown) => {
        if (montado.current) setError(e ?? new Error("No se pudo actualizar."));
      })
      .finally(() => {
        enVuelo.current = false;
        if (montado.current) setActualizando(false);
      });
  }, []);

  useEffect(() => {
    montado.current = true;
    const situacion = () => ({
      visible: document.visibilityState === "visible",
      enVuelo: enVuelo.current,
      msDesdeUltimo: ultimoInicio.current === null ? Infinity : Date.now() - ultimoInicio.current,
    });

    refrescar();
    const intervalo = setInterval(() => {
      if (tocaRefrescoPorIntervalo(situacion())) refrescar();
    }, MS_REFRESCO_AUTOMATICO);
    const alCambiarVisibilidad = () => {
      if (tocaRefrescoAlVolver(situacion())) refrescar();
    };
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    return () => {
      montado.current = false;
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [refrescar]);

  return { datos, error, actualizadoEn, actualizando, refrescar };
}
