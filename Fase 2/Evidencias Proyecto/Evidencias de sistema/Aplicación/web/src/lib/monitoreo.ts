import { buscarComuna } from "./comunas";
import type { CamionOperacion, ComunaZona, DetalleRuta, OrdenTransporte, ResumenMonitoreo } from "../types";

/** Desde cuántos bultos un camión cubre su costo de salida. */
export const META_BULTOS_POR_CAMION = 25;

/** Órdenes que siguen en bodega: su camión cuenta como «en bodega» aunque todavía no tenga ruta. */
export const ESTADOS_EN_BODEGA = ["en_bodega", "carga_parcial"];

/** Órdenes que todavía no salen. Incluye `carga_confirmada`, que es lo que suele llevar una ruta planificada. */
export const ESTADOS_SIN_SALIR = [...ESTADOS_EN_BODEGA, "carga_confirmada"];

export interface DatosMonitoreo {
  /** Detalle de las rutas abiertas (planificadas y en ruta). */
  abiertas: DetalleRuta[];
  /** Detalle de las rutas cerradas recientes. No aparecen en la lista: solo cuentan para las fallidas de hoy. */
  cerradas: DetalleRuta[];
  /**
   * Órdenes de cada ruta en ruta (`GET /v2/ordenes?ruta_id=`). Solo de esas: la API rellena `ruta_id` al iniciar la
   * ruta, así que en una planificada el filtro puede volver vacío.
   */
  ordenesPorRuta: Map<number, OrdenTransporte[]>;
  /** Órdenes con estado en `ESTADOS_SIN_SALIR`. */
  ordenesSinSalir: OrdenTransporte[];
  comunas: ComunaZona[];
  /** AAAA-MM-DD, en hora local. */
  hoy: string;
}

export interface Monitoreo {
  camiones: CamionOperacion[];
  resumen: ResumenMonitoreo;
}

const dos = (n: number) => String(n).padStart(2, "0");

/** AAAA-MM-DD en la hora local del navegador. Una entrega a las 22:00 de Chile es de ese día, no del siguiente en UTC. */
export function fechaLocal(valor: Date | string): string {
  const d = typeof valor === "string" ? new Date(valor) : valor;
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** La zona de la primera parada. Si no se reconoce su comuna, ninguna: no se inventa una mezcla ni se busca otra. */
export function zonaDeRuta(ruta: DetalleRuta, comunas: ComunaZona[]): string | null {
  const comuna = ruta.paradas[0]?.comuna;
  if (!comuna) return null;
  return buscarComuna(comunas, comuna)?.zonaNombre ?? null;
}

/** «2 no entregadas · Cliente ausente». Una línea por motivo; sin fallidas, ninguna. */
export function observacionesDeRuta(ruta: DetalleRuta): string[] {
  const porMotivo = new Map<string, number>();
  for (const parada of ruta.paradas) {
    if (parada.entrega?.resultado !== "fallida") continue;
    const motivo = parada.entrega.motivo || "sin motivo";
    porMotivo.set(motivo, (porMotivo.get(motivo) ?? 0) + 1);
  }
  return [...porMotivo].map(([motivo, n]) => `${n} ${n === 1 ? "no entregada" : "no entregadas"} · ${motivo}`);
}

/**
 * Bultos de una ruta en curso. El total es lo cargado en el camión; «entregados» suma los bultos de las órdenes cuyas
 * paradas de esta ruta están todas entregadas. Es una aproximación: en una entrega parcial cuenta la orden completa,
 * por eso la pantalla lo rotula «Bultos en paradas entregadas».
 */
function bultosEnRuta(ruta: DetalleRuta, ordenes: OrdenTransporte[]) {
  let entregados = 0;
  let totales = 0;
  for (const orden of ordenes) {
    const paradas = ruta.paradas.filter((p) => p.orden.id === orden.id);
    totales += orden.avance.bultosCargados;
    if (paradas.length > 0 && paradas.every((p) => p.entregada)) entregados += orden.avance.bultosCargados;
  }
  return { entregados, totales };
}

/** Lo que la API entrega, convertido a camiones y resumen. Sin llamadas: todo lo que necesita viene en `datos`. */
export function armarMonitoreo(datos: DatosMonitoreo): Monitoreo {
  const camiones: CamionOperacion[] = [];
  const patentes = new Set<string>();
  const ordenesEnRutas = new Set<number>();

  // Primero las rutas en curso: si un camión además tiene otra planificada para después, manda la que está haciendo.
  const abiertas = [...datos.abiertas].sort((a, b) => Number(b.estado === "en_ruta") - Number(a.estado === "en_ruta"));

  for (const ruta of abiertas) {
    for (const parada of ruta.paradas) ordenesEnRutas.add(parada.orden.id);
    if (patentes.has(ruta.vehiculo.patente)) continue;
    patentes.add(ruta.vehiculo.patente);

    if (ruta.estado === "en_ruta") {
      const bultos = bultosEnRuta(ruta, datos.ordenesPorRuta.get(ruta.id) ?? []);
      // Entregó todo lo que tenía que resolver: falta que despacho cierre la ruta (el conductor no puede).
      const resuelta = ruta.paradas.length > 0 && ruta.paradas.every((p) => p.resuelta);
      camiones.push({
        patente: ruta.vehiculo.patente,
        ruta: ruta.codigo,
        zona: zonaDeRuta(ruta, datos.comunas),
        bultosEntregados: bultos.entregados,
        bultosTotales: bultos.totales,
        estado: resuelta ? "entregado" : "en_ruta",
        observaciones: observacionesDeRuta(ruta),
      });
    } else {
      // Planificada: el camión sigue en bodega. Sus bultos salen de las órdenes de sus paradas, por id.
      const ids = new Set(ruta.paradas.map((p) => p.orden.id));
      const totales = datos.ordenesSinSalir.filter((o) => ids.has(o.id)).reduce((s, o) => s + o.avance.bultos, 0);
      camiones.push({
        patente: ruta.vehiculo.patente,
        ruta: ruta.codigo,
        zona: zonaDeRuta(ruta, datos.comunas),
        bultosEntregados: 0,
        bultosTotales: totales,
        estado: "en_bodega",
        observaciones: [],
      });
    }
  }

  // Camiones cargando órdenes que todavía no están en ninguna ruta: son los que despacho necesita para armar rutas.
  const sinRuta = new Map<string, number>();
  for (const orden of datos.ordenesSinSalir) {
    if (!ESTADOS_EN_BODEGA.includes(orden.estado) || !orden.vehiculoCarga || ordenesEnRutas.has(orden.id)) continue;
    const patente = orden.vehiculoCarga.patente;
    if (patentes.has(patente)) continue;
    sinRuta.set(patente, (sinRuta.get(patente) ?? 0) + orden.avance.bultos);
  }
  for (const [patente, totales] of [...sinRuta].sort(([a], [b]) => a.localeCompare(b))) {
    camiones.push({
      patente,
      ruta: "Sin ruta",
      zona: null,
      bultosEntregados: 0,
      bultosTotales: totales,
      estado: "en_bodega",
      observaciones: [],
    });
  }

  // Fallidas de hoy por la fecha de la entrega, no de la ruta: una ruta de ayer que falla esta mañana cuenta hoy.
  const entregasFallidas = [...datos.abiertas, ...datos.cerradas]
    .flatMap((r) => r.paradas)
    .filter((p) => p.entrega?.resultado === "fallida" && p.entrega.ocurridoEn && fechaLocal(p.entrega.ocurridoEn) === datos.hoy)
    .length;

  return {
    camiones,
    resumen: {
      camionesEnRuta: camiones.filter((c) => c.estado === "en_ruta" || c.estado === "entregado").length,
      camionesEnBodega: camiones.filter((c) => c.estado === "en_bodega").length,
      // Los mismos camiones de la lista, para que el número y el anillo del dashboard cuadren entre sí.
      bultosEntregados: camiones.reduce((s, c) => s + c.bultosEntregados, 0),
      entregasFallidas,
      camionesSobreEquilibrio: camiones.filter((c) => c.bultosTotales >= META_BULTOS_POR_CAMION).length,
    },
  };
}
