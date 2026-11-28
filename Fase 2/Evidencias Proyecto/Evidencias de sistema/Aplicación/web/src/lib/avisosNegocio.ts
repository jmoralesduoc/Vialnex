import type {
  AvisoProveedor,
  Camion,
  CamionOperacion,
  Indisponibilidad,
  OrdenTransporte,
  Proveedor,
  ResumenMonitoreo,
  Venta,
} from "../types";
import { ETIQUETA_MOTIVO_INDISPONIBILIDAD } from "../types";
import { detalleAvisoDocumento, gravedadAviso, type GravedadAviso } from "./avisosDocumentos";
import { documentosPendientes } from "./flota";
import { formatearFecha } from "./formato";

/**
 * Avisos de negocio: lo que está esperando que alguien haga algo, calculado con el estado de las ventas, órdenes, rutas
 * y camiones. No hay mensajes entre personas: cada área ve lo que le toca según los módulos que tiene.
 */

/** De más a menos grave. Los colores salen de aquí: rojo, naranja y amarillo. */
export type Nivel = "critico" | "urgente" | "aviso";

export const ORDEN_NIVEL: Nivel[] = ["critico", "urgente", "aviso"];

export type AreaAviso = "ventas" | "despacho" | "bodega" | "rutas" | "monitoreo" | "flota";

/** En el orden en que se muestran en el popup. */
export const ORDEN_AREAS_AVISO: AreaAviso[] = ["ventas", "despacho", "bodega", "rutas", "monitoreo", "flota"];

export const ETIQUETA_AREA_AVISO: Record<AreaAviso, string> = {
  ventas: "Mis ventas",
  despacho: "Despacho",
  bodega: "Bodega",
  rutas: "Rutas",
  monitoreo: "Monitoreo",
  flota: "Flota y documentos",
};

/** Cuánto lleva algo esperando para pasar a urgente (un turno) y a crítico (un día). */
export const HORAS_URGENTE = 8;
export const HORAS_CRITICO = 24;
/** Días sin respuesta de un proveedor, después de avisarle, para volver a avisar. */
export const DIAS_SIN_RESPUESTA = 3;
/** Días sin fecha de regreso a partir de los cuales un camión no disponible se marca urgente. */
export const DIAS_SIN_REGRESO = 7;

export interface Aviso {
  id: string;
  area: AreaAviso;
  nivel: Nivel;
  /** Texto corto del chip: «Pendiente», «Vencido», «Por confirmar»... */
  etiqueta: string;
  titulo: string;
  /** Línea gris bajo el título (proveedor, cliente...). */
  subtitulo?: string;
  detalle: string;
  /** Cuánto va hecho: «3 de 5 bultos cargados». */
  progreso?: { actual: number; total: number };
  /** Texto del botón-enlace al pie: «Despachar →». */
  accion: string;
  destino: { ruta: string; estado?: unknown };
  /** Módulo al que lleva: sin él, el aviso no se muestra. */
  modulo: string;
}

export interface DatosAvisos {
  /** Ventas que esperan su orden de transporte (`GET /v2/ventas?sin_orden=true`). */
  ventas: Venta[];
  ordenes: OrdenTransporte[];
  camiones: Camion[];
  proveedores: Proveedor[];
  indisponibilidades: Indisponibilidad[];
  avisosProveedor: AvisoProveedor[];
  operacion: CamionOperacion[];
  resumen: ResumenMonitoreo | null;
}

export const DATOS_AVISOS_VACIOS: DatosAvisos = {
  ventas: [],
  ordenes: [],
  camiones: [],
  proveedores: [],
  indisponibilidades: [],
  avisosProveedor: [],
  operacion: [],
  resumen: null,
};

export interface ContextoAvisos {
  /** Módulos de la persona: define qué avisos le llegan. */
  modulos: string[];
  usuarioId: string;
  /** Una persona de bodega ve sus propias órdenes; el resto ve el conjunto. */
  esBodeguero: boolean;
  ahora?: Date;
}

/** Órdenes que todavía pueden recibir ruta: en bodega o con la carga cerrada. */
const ESTADOS_ASIGNABLES_A_RUTA = ["en_bodega", "carga_confirmada", "carga_parcial"];

export function horasDesde(iso: string, ahora: Date): number {
  return Math.max(0, (ahora.getTime() - new Date(iso).getTime()) / 3_600_000);
}

/** Cuánto lleva esperando algo, en la unidad que se lee mejor. */
export function textoEspera(horas: number): string {
  if (horas < 1) return "menos de 1 hora";
  if (horas < 48) {
    const h = Math.floor(horas);
    return `${h} ${h === 1 ? "hora" : "horas"}`;
  }
  return `${Math.floor(horas / 24)} días`;
}

export function nivelPorEspera(horas: number): Nivel {
  if (horas >= HORAS_CRITICO) return "critico";
  return horas >= HORAS_URGENTE ? "urgente" : "aviso";
}

const ETIQUETA_ESPERA: Record<Nivel, string> = { critico: "Atrasado", urgente: "Demorado", aviso: "Pendiente" };

function masGrave(a: Nivel, b: Nivel): Nivel {
  return ORDEN_NIVEL.indexOf(a) <= ORDEN_NIVEL.indexOf(b) ? a : b;
}

const NIVEL_DE_DOCUMENTO: Record<GravedadAviso, Nivel> = { vencido: "critico", urgente: "urgente", proximo: "aviso" };
const ETIQUETA_DOCUMENTO_NIVEL: Record<GravedadAviso, string> = {
  vencido: "Vencido",
  urgente: "Vence esta semana",
  proximo: "Por vencer",
};

/** Desde cuándo espera la orden: desde que se asignó, o desde que se creó. */
export function fechaDesdeEstado(orden: OrdenTransporte): string {
  return orden.asignadaA?.desde ?? orden.creadaEn;
}

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** Horas de la más antigua; las que no traen fecha cuentan como recién llegadas. */
function masAntigua(fechas: (string | null)[], ahora: Date): number {
  return Math.max(0, ...fechas.filter((f): f is string => f !== null).map((f) => horasDesde(f, ahora)));
}

/** Ya no queda ninguna posición pendiente: falta confirmar la carga. Lo dice el avance que calcula la base. */
export const todoRevisado = (o: OrdenTransporte) => o.avance.posiciones > 0 && o.avance.pendientes === 0;

export function construirAvisos(datos: DatosAvisos, contexto: ContextoAvisos): Aviso[] {
  const ahora = contexto.ahora ?? new Date();
  const tiene = (modulo: string) => contexto.modulos.includes(modulo);
  const avisos: Aviso[] = [];

  const ventasSinOrden = datos.ventas;
  // El listado de ventas no trae la fecha de registro, así que no se puede medir la espera: se muestra cuándo
  // se despacha la más próxima.
  const proximoDespacho = (ventas: Venta[]) => {
    const fecha = ventas.map((v) => v.fechaDespacho).filter((f): f is string => f !== null).sort()[0];
    return fecha ? ` La más próxima se despacha el ${fecha.split("-").reverse().join("-")}.` : "";
  };
  const enBodega = datos.ordenes.filter((o) => o.estado === "en_bodega");

  // ---------------------------------------------------------------- Mis ventas
  if (tiene("ventas")) {
    const mias = ventasSinOrden.filter((v) => v.vendedorId === contexto.usuarioId);
    if (mias.length > 0) {
      avisos.push({
        id: "ventas-mias-sin-orden",
        area: "ventas",
        nivel: "aviso",
        etiqueta: ETIQUETA_ESPERA.aviso,
        titulo: `${plural(mias.length, "venta tuya espera", "ventas tuyas esperan")} su orden de transporte`,
        detalle: `Despacho todavía no genera su orden.${proximoDespacho(mias)}`,
        accion: "Ver mis ventas →",
        destino: { ruta: "/ventas" },
        modulo: "ventas",
      });
    }
  }

  // ---------------------------------------------------------------- Despacho
  if (tiene("ordenes")) {
    if (ventasSinOrden.length > 0) {
      avisos.push({
        id: "despacho-ventas-sin-orden",
        area: "despacho",
        nivel: "aviso",
        etiqueta: ETIQUETA_ESPERA.aviso,
        titulo: `${plural(ventasSinOrden.length, "venta espera", "ventas esperan")} su orden de transporte`,
        detalle: `Falta generar la orden.${proximoDespacho(ventasSinOrden)}`,
        accion: "Generar órdenes →",
        destino: { ruta: "/ordenes" },
        modulo: "ordenes",
      });
    }

    const sinBodeguero = enBodega.filter((o) => o.asignadaA === null);
    if (sinBodeguero.length > 0) {
      avisos.push({
        id: "despacho-ordenes-sin-bodeguero",
        area: "despacho",
        nivel: "urgente",
        etiqueta: "Sin asignar",
        titulo: `${plural(sinBodeguero.length, "orden sin bodeguero", "órdenes sin bodeguero")}`,
        detalle: "Nadie la va a armar hasta que se asigne a una persona de bodega.",
        accion: "Asignar →",
        destino: { ruta: "/ordenes" },
        modulo: "ordenes",
      });
    }
  }

  // ---------------------------------------------------------------- Bodega
  if (tiene("bodega")) {
    if (contexto.esBodeguero) {
      const mias = enBodega.filter((o) => o.asignadaA?.id === contexto.usuarioId);
      for (const orden of mias) {
        const { cargadas, posiciones } = orden.avance;
        const horas = horasDesde(fechaDesdeEstado(orden), ahora);
        if (todoRevisado(orden)) {
          avisos.push({
            id: `bodega-confirmar-${orden.id}`,
            area: "bodega",
            nivel: "urgente",
            etiqueta: "Por confirmar",
            titulo: `${orden.codigo}: todas las posiciones revisadas`,
            detalle: "Falta confirmar la carga para que salga a ruta.",
            progreso: { actual: cargadas, total: posiciones },
            accion: "Confirmar carga →",
            destino: { ruta: "/bodega" },
            modulo: "bodega",
          });
        } else if (cargadas === 0) {
          avisos.push({
            id: `bodega-nueva-${orden.id}`,
            area: "bodega",
            nivel: nivelPorEspera(horas),
            etiqueta: "Nueva",
            titulo: `Te asignaron ${orden.codigo}`,
            detalle: `${plural(orden.avance.bultos, "bulto", "bultos")} por cargar. Asignada hace ${textoEspera(horas)}.`,
            accion: "Ver bodega →",
            destino: { ruta: "/bodega" },
            modulo: "bodega",
          });
        } else {
          const nivel = nivelPorEspera(horas);
          avisos.push({
            id: `bodega-armando-${orden.id}`,
            area: "bodega",
            nivel,
            etiqueta: nivel === "aviso" ? "En proceso" : ETIQUETA_ESPERA[nivel],
            titulo: `${orden.codigo}: ${cargadas} de ${posiciones} posiciones cargadas`,
            detalle: `Lleva ${textoEspera(horas)} en bodega.`,
            progreso: { actual: cargadas, total: posiciones },
            accion: "Seguir cargando →",
            destino: { ruta: "/bodega" },
            modulo: "bodega",
          });
        }
      }
    } else {
      const porConfirmar = enBodega.filter(todoRevisado);
      const enProceso = enBodega.filter((o) => !todoRevisado(o));
      if (enProceso.length > 0) {
        const total = enProceso.reduce((s, o) => s + o.avance.posiciones, 0);
        const cargadas = enProceso.reduce((s, o) => s + o.avance.cargadas, 0);
        const nivel = nivelPorEspera(masAntigua(enProceso.map(fechaDesdeEstado), ahora));
        avisos.push({
          id: "bodega-armando",
          area: "bodega",
          nivel,
          etiqueta: nivel === "aviso" ? "En proceso" : ETIQUETA_ESPERA[nivel],
          titulo: `${plural(enProceso.length, "orden se está cargando", "órdenes se están cargando")} en bodega`,
          detalle: `${cargadas} de ${total} posiciones cargadas entre todas.`,
          progreso: { actual: cargadas, total },
          accion: "Ver bodega →",
          destino: { ruta: "/bodega" },
          modulo: "bodega",
        });
      }
      if (porConfirmar.length > 0) {
        avisos.push({
          id: "bodega-por-confirmar",
          area: "bodega",
          nivel: "urgente",
          etiqueta: "Por confirmar",
          titulo: `${plural(porConfirmar.length, "orden con todas sus posiciones revisadas", "órdenes con todas sus posiciones revisadas")}`,
          detalle: "Falta que bodega confirme la carga para que salgan a ruta.",
          accion: "Ver bodega →",
          destino: { ruta: "/bodega" },
          modulo: "bodega",
        });
      }
    }
  }

  // ---------------------------------------------------------------- Rutas
  if (tiene("rutas")) {
    // La ruta de cada orden la guarda la API (`rutaCodigo`).
    const sinRuta = datos.ordenes.filter((o) => ESTADOS_ASIGNABLES_A_RUTA.includes(o.estado) && !o.rutaCodigo);
    if (sinRuta.length > 0) {
      const horas = masAntigua(sinRuta.map(fechaDesdeEstado), ahora);
      const bloqueadas = sinRuta.filter((o) => o.estado !== "en_bodega").length;
      const nivel = bloqueadas > 0 ? masGrave("urgente", nivelPorEspera(horas)) : nivelPorEspera(horas);
      avisos.push({
        id: "rutas-ordenes-sin-ruta",
        area: "rutas",
        nivel,
        etiqueta: bloqueadas > 0 ? "Carga lista" : ETIQUETA_ESPERA[nivel],
        titulo: `${plural(sinRuta.length, "orden sin ruta asignada", "órdenes sin ruta asignada")}`,
        detalle:
          bloqueadas > 0
            ? `${plural(bloqueadas, "ya tiene", "ya tienen")} la carga cerrada y espera${bloqueadas === 1 ? "" : "n"} ruta para salir.`
            : `La más antigua lleva ${textoEspera(horas)}. Falta asignarle una ruta.`,
        accion: "Asignar ruta →",
        destino: { ruta: "/rutas" },
        modulo: "rutas",
      });
    }
  }

  // ---------------------------------------------------------------- Monitoreo
  if (tiene("monitoreo")) {
    for (const camion of datos.operacion.filter((c) => c.estado === "entregado")) {
      avisos.push({
        id: `monitoreo-cierre-${camion.patente}`,
        area: "monitoreo",
        nivel: "urgente",
        etiqueta: "Por cerrar",
        titulo: `${camion.patente} · ${camion.ruta}`,
        detalle: "Entregó todos sus bultos. Falta cerrar el servicio.",
        progreso: { actual: camion.bultosEntregados, total: camion.bultosTotales },
        accion: "Ir a cierre →",
        destino: { ruta: "/monitoreo", estado: { resaltar: camion.patente } },
        modulo: "monitoreo",
      });
    }
    if (datos.resumen && datos.resumen.entregasFallidas > 0) {
      avisos.push({
        id: "monitoreo-fallidas",
        area: "monitoreo",
        nivel: "critico",
        etiqueta: "Fallidas",
        titulo: `${plural(datos.resumen.entregasFallidas, "entrega fallida", "entregas fallidas")} hoy`,
        detalle: "Hay que revisar el motivo y reprogramar con el cliente.",
        accion: "Ver monitoreo →",
        destino: { ruta: "/monitoreo" },
        modulo: "monitoreo",
      });
    }
    for (const camion of datos.operacion.filter((c) => c.estado === "en_ruta")) {
      // Las observaciones de documentos ya se avisan, con la fecha real, en Flota y documentos.
      for (const observacion of camion.observaciones.filter((o) => !/venc/i.test(o))) {
        avisos.push({
          id: `monitoreo-obs-${camion.patente}-${observacion}`,
          area: "monitoreo",
          nivel: "urgente",
          etiqueta: "Atención",
          titulo: `${camion.patente} · ${camion.ruta}`,
          detalle: observacion,
          progreso: { actual: camion.bultosEntregados, total: camion.bultosTotales },
          accion: "Ver monitoreo →",
          destino: { ruta: "/monitoreo", estado: { resaltar: camion.patente } },
          modulo: "monitoreo",
        });
      }
    }
  }

  // ---------------------------------------------------------------- Flota y documentos
  const modulosFlota = ["mantenimiento", "flota"].filter(tiene);
  if (modulosFlota.length > 0) {
    const veDisponibilidad = tiene("mantenimiento");
    const nombreProveedor = (id: string | null) =>
      (id ? datos.proveedores.find((p) => p.id === id)?.nombre : undefined) ?? "Sin proveedor";
    const pendientes = documentosPendientes(datos.camiones, ahora);

    for (const d of pendientes) {
      const gravedad = gravedadAviso(d, ahora);
      avisos.push({
        id: `flota-doc-${d.camion.id}-${d.tipo}`,
        area: "flota",
        nivel: NIVEL_DE_DOCUMENTO[gravedad],
        etiqueta: ETIQUETA_DOCUMENTO_NIVEL[gravedad],
        titulo: d.camion.patente,
        subtitulo: nombreProveedor(d.camion.proveedorId),
        detalle: detalleAvisoDocumento(d, ahora),
        accion: veDisponibilidad ? "Renovar fecha →" : "Ver flota →",
        // Los documentos se editan solo en Disponibilidad y documentos; sin ese módulo, se lleva a la flota.
        destino: veDisponibilidad
          ? { ruta: "/mantenimiento", estado: { renovar: { camionId: d.camion.id, tipo: d.tipo } } }
          : { ruta: "/flota" },
        modulo: veDisponibilidad ? "mantenimiento" : "flota",
      });
    }

    if (veDisponibilidad) {
      const hoy = ahora.toISOString().slice(0, 10);
      for (const ind of datos.indisponibilidades.filter((i) => i.estado === "vigente")) {
        const camion = datos.camiones.find((c) => c.id === ind.camionId);
        const dias = Math.floor(horasDesde(`${ind.desde}T00:00:00`, ahora) / 24);
        const regresoVencido = ind.regresoEstimado !== null && ind.regresoEstimado < hoy;
        const sinFecha = ind.regresoEstimado === null && dias >= DIAS_SIN_REGRESO;
        avisos.push({
          id: `flota-indisponible-${ind.id}`,
          area: "flota",
          nivel: regresoVencido || sinFecha ? "urgente" : "aviso",
          etiqueta: regresoVencido ? "Regreso vencido" : sinFecha ? "Sin fecha de regreso" : "No disponible",
          titulo: camion?.patente ?? "Camión",
          subtitulo: camion ? nombreProveedor(camion.proveedorId) : undefined,
          detalle: regresoVencido
            ? `Se esperaba de vuelta el ${formatearFecha(ind.regresoEstimado!)} y sigue fuera (${ETIQUETA_MOTIVO_INDISPONIBILIDAD[ind.motivo].toLowerCase()}).`
            : `${ETIQUETA_MOTIVO_INDISPONIBILIDAD[ind.motivo]}, desde el ${formatearFecha(ind.desde)}${
                ind.regresoEstimado ? `. Regresa el ${formatearFecha(ind.regresoEstimado)}` : ". Sin fecha de regreso"
              }.`,
          accion: "Ver disponibilidad →",
          destino: { ruta: "/mantenimiento" },
          modulo: "mantenimiento",
        });
      }

      // Seguimiento al proveedor: falta avisarle, o ya se le avisó y no ha entregado el documento.
      const porProveedor = new Map<string, typeof pendientes>();
      for (const d of pendientes) {
        const id = d.camion.proveedorId;
        if (id) porProveedor.set(id, [...(porProveedor.get(id) ?? []), d]);
      }
      for (const [proveedorId, docs] of porProveedor) {
        const ultimo = datos.avisosProveedor
          .filter((a) => a.proveedorId === proveedorId)
          .sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
        const hayVencidos = docs.some((d) => d.estado === "vencido");
        const nombre = nombreProveedor(proveedorId);
        const cuantos = plural(docs.length, "documento pendiente", "documentos pendientes");
        if (!ultimo) {
          avisos.push({
            id: `flota-sin-avisar-${proveedorId}`,
            area: "flota",
            nivel: hayVencidos ? "critico" : "aviso",
            etiqueta: "Sin avisar",
            titulo: `Falta avisar a ${nombre}`,
            detalle: `${cuantos} en sus camiones y todavía no se le ha avisado.`,
            accion: "Avisar →",
            destino: { ruta: "/mantenimiento" },
            modulo: "mantenimiento",
          });
        } else if (horasDesde(ultimo.fecha, ahora) >= DIAS_SIN_RESPUESTA * 24) {
          avisos.push({
            id: `flota-sin-respuesta-${proveedorId}`,
            area: "flota",
            nivel: hayVencidos ? "critico" : "urgente",
            etiqueta: "Sin respuesta",
            titulo: `${nombre} no ha respondido`,
            detalle: `Se le avisó hace ${textoEspera(horasDesde(ultimo.fecha, ahora))} y siguen ${cuantos}.`,
            accion: "Avisar de nuevo →",
            destino: { ruta: "/mantenimiento" },
            modulo: "mantenimiento",
          });
        }
      }
    }
  }

  return ordenarAvisosNegocio(avisos);
}

/** Por área en el orden del popup y, dentro de cada una, lo más grave primero. */
export function ordenarAvisosNegocio(avisos: Aviso[]): Aviso[] {
  return avisos
    .map((aviso, indice) => ({ aviso, indice }))
    .sort(
      (a, b) =>
        ORDEN_AREAS_AVISO.indexOf(a.aviso.area) - ORDEN_AREAS_AVISO.indexOf(b.aviso.area) ||
        ORDEN_NIVEL.indexOf(a.aviso.nivel) - ORDEN_NIVEL.indexOf(b.aviso.nivel) ||
        a.indice - b.indice,
    )
    .map((x) => x.aviso);
}

export function nivelMaximo(avisos: Aviso[]): Nivel | null {
  return ORDEN_NIVEL.find((n) => avisos.some((a) => a.nivel === n)) ?? null;
}
