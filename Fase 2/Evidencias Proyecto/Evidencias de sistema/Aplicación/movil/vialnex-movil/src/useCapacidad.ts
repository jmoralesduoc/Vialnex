import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorApi, mensajeDeError } from './api';
import { capacidadDeOrden, CapacidadVehiculo } from './vehiculos';

export type ErrorCapacidad = { titulo: string; mensaje: string };

// Ocupación de todo el camión de una orden, desde GET /v2/ordenes/:id/capacidad.
// El servidor suma las órdenes que comparten el vehículo; acá no se suma nada.
//
// - vehiculoId: el camión elegido. Al cambiar se descarta lo anterior y se consulta de nuevo;
//   null es «sin camión elegido», que no es un error ni se muestra como cero.
// - refrescar(): después de escanear, registrar una incidencia o pedirlo a mano. Las llamadas que
//   llegan con una consulta en curso se juntan en UNA sola consulta más, al terminar la actual:
//   veinte escaneos seguidos no son veinte consultas.
export function useCapacidad(orden: string, vehiculoId: number | null) {
  const [datos, setDatos] = useState<CapacidadVehiculo | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<ErrorCapacidad | null>(null);
  const [sinVehiculo, setSinVehiculo] = useState(vehiculoId == null);

  // generacion: sube al cambiar de camión o al desmontar. Una respuesta de una generación anterior
  // se descarta, para no mostrar el camión viejo encima del nuevo.
  const generacion = useRef(0);
  const ciclo = useRef<Promise<void> | null>(null);
  const otraVez = useRef(false);
  const ultimo = useRef<CapacidadVehiculo | null>(null);

  const unaVez = useCallback(async () => {
    const gen = generacion.current;
    setCargando(true);
    try {
      const d = await capacidadDeOrden(orden);
      if (gen !== generacion.current) return;
      ultimo.current = d;
      setDatos(d);
      setError(null);
      setSinVehiculo(false);
    } catch (e) {
      if (gen !== generacion.current) return;
      ultimo.current = null;
      // Sin valores viejos ni inventados: si no se pudo consultar, no se muestra ocupación.
      setDatos(null);
      if (!(e instanceof ErrorApi)) {
        setError({ titulo: 'No se pudo consultar la capacidad', mensaje: mensajeDeError(e) });
      } else if (e.codigo === 'ORDEN_SIN_VEHICULO') {
        setSinVehiculo(true);
        setError(null);
      } else if (e.status === 401) {
        // Sesión caída: el cliente HTTP ya volvió al login. Nada que mostrar acá.
        setError(null);
      } else if (e.status === 403) {
        setError({ titulo: 'No estás autorizado para consultar esta orden', mensaje: e.message });
      } else if (e.status === 404 && !e.codigo) {
        // 404 sin código: la ruta no existe en el servidor (Nest responde «Cannot GET …»).
        // Ese texto técnico no le sirve a quien está cargando.
        setError({
          titulo: 'Capacidad no disponible',
          mensaje: 'El servidor todavía no entrega la capacidad del camión. Puedes seguir cargando; avisa a soporte.',
        });
      } else if (e.status === 404) {
        setError({ titulo: 'La orden o su información de capacidad no está disponible', mensaje: e.message });
      } else {
        setError({ titulo: 'No se pudo consultar la capacidad', mensaje: e.message });
      }
    } finally {
      if (gen === generacion.current) setCargando(false);
    }
  }, [orden]);

  const refrescar = useCallback((): Promise<void> => {
    if (ciclo.current) {
      otraVez.current = true;
      return ciclo.current;
    }
    ciclo.current = (async () => {
      do {
        otraVez.current = false;
        await unaVez();
      } while (otraVez.current);
      ciclo.current = null;
    })();
    return ciclo.current;
  }, [unaVez]);

  // Al abrir la orden y cada vez que cambia el camión.
  useEffect(() => {
    generacion.current += 1;
    ultimo.current = null;
    setDatos(null);
    setError(null);
    setCargando(false);
    if (vehiculoId == null) {
      setSinVehiculo(true);
      return;
    }
    setSinVehiculo(false);
    // Si había una consulta en curso (del camión anterior), su respuesta se descarta y se repite.
    refrescar();
  }, [orden, vehiculoId, refrescar]);

  // Al salir de la pantalla, las respuestas que lleguen tarde no tocan nada.
  useEffect(() => () => {
    generacion.current += 1;
  }, []);

  return {
    datos,
    cargando,
    error,
    sinVehiculo,
    refrescar,
    // Lo último que respondió el servidor, para leerlo justo después de await refrescar().
    actual: () => ultimo.current,
  };
}
