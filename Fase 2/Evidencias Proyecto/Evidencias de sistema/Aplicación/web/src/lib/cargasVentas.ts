import type { ResultadoCargaApi } from "../api/ventas";
import { esErrorDeConfiguracion, mensajeErrorApi } from "./erroresApi";
import { erroresApiImportada, type VentaImportada } from "./importarVenta";

/**
 * lista: se puede enviar · con_errores: le falta algo obligatorio, no se envía · enviando: va en la llamada ·
 * registrada: la API la creó · rechazada: la API la rechazó con un motivo; se corrige y se reenvía sola.
 */
export type EstadoFila = "lista" | "con_errores" | "enviando" | "registrada" | "rechazada";

export interface RechazoFila {
  codigo: string | null;
  /** Texto que manda la API. */
  motivo: string;
  /** Lo que se le muestra a la persona. */
  mensaje: string;
  /** `SIN_TARIFA`: no se arregla corrigiendo la venta sino la configuración de tarifas. */
  deConfiguracion: boolean;
}

/** Una venta de un archivo cargado, con lo que se sabe de ella y en qué va. */
export interface FilaImportada {
  id: string;
  venta: VentaImportada;
  errores: string[];
  estado: EstadoFila;
  /** Lo que devolvió la API al registrarla. `neto` lo calcula la base. */
  registro?: { ventaId: number; lineas: number; neto: number };
  rechazo?: RechazoFila;
  /** Fallo de la llamada completa (sin conexión, 403...). */
  mensaje?: string;
}

/** Un archivo que se cargó: queda en el historial aunque no se haya enviado. */
export interface CargaVentas {
  id: string;
  nombreArchivo: string;
  /** Fecha y hora ISO en que se cargó. */
  fecha: string;
  filas: FilaImportada[];
  /** Avisos que valen para todo el archivo. */
  avisos: string[];
}

export type EstadoCarga = "procesada" | "con_errores" | "pendiente";

export const ETIQUETA_ESTADO_CARGA: Record<EstadoCarga, string> = {
  procesada: "Procesada",
  con_errores: "Con errores",
  pendiente: "Pendiente",
};

/** Procesada si todas sus ventas se registraron; con errores si alguna no se puede enviar o fue rechazada; si no, pendiente. */
export function estadoCarga(filas: FilaImportada[]): EstadoCarga {
  if (filas.length > 0 && filas.every((f) => f.estado === "registrada")) return "procesada";
  if (filas.some((f) => f.estado === "con_errores" || f.estado === "rechazada")) return "con_errores";
  return "pendiente";
}

/** Cuántas ventas del archivo no se pueden enviar o fueron rechazadas. */
export function ventasConProblemas(filas: FilaImportada[]): number {
  return filas.filter((f) => f.estado === "con_errores" || f.estado === "rechazada").length;
}

/** Líneas de producto de todo el archivo. */
export function productosDeCarga(filas: FilaImportada[]): number {
  return filas.reduce((total, f) => total + f.venta.productos.length, 0);
}

/** Suma de los netos que devolvió la API para las ventas registradas. No calcula ningún precio. */
export function netoRegistrado(filas: FilaImportada[]): number {
  return filas.reduce((total, f) => total + (f.registro?.neto ?? 0), 0);
}

/**
 * Las que se mandan en la próxima llamada: las listas que nunca se enviaron y las rechazadas (ya corregidas o no).
 * Nunca una registrada: volver a mandarla la duplicaría.
 */
export function filasPorEnviar(filas: FilaImportada[]): FilaImportada[] {
  return filas.filter((f) => (f.estado === "lista" || f.estado === "rechazada") && f.errores.length === 0);
}

/**
 * Cruza la respuesta de `POST /v2/ventas/carga` con las filas enviadas, por folio. Una fila enviada que no aparece
 * en ninguna de las dos listas queda rechazada: no se sabe si entró, y es mejor revisarla que darla por buena.
 */
export function aplicarResultadoCarga(
  filas: FilaImportada[],
  enviadas: Set<string>,
  resultado: ResultadoCargaApi,
  zonaDeComuna: (comuna: string) => string | undefined = () => undefined,
): FilaImportada[] {
  const creadas = new Map(resultado.ventas.map((v) => [v.folio, v]));
  const errores = new Map(resultado.errores.map((e) => [e.folio, e]));

  return filas.map((fila) => {
    if (!enviadas.has(fila.id)) return fila;
    const { folio } = fila.venta;
    const creada = creadas.get(folio);
    if (creada) {
      return {
        ...fila,
        estado: "registrada",
        registro: { ventaId: creada.venta_id, lineas: creada.lineas, neto: creada.neto },
        rechazo: undefined,
        mensaje: undefined,
      };
    }
    const error = errores.get(folio);
    const codigo = error?.codigo ?? null;
    const motivo = error?.motivo ?? "La API no informó el resultado de esta venta. Revisa el listado de ventas antes de reenviarla.";
    return {
      ...fila,
      estado: "rechazada",
      rechazo: {
        codigo,
        motivo,
        mensaje: mensajeErrorApi(codigo, motivo, {}, {
          comuna: fila.venta.comuna,
          zona: zonaDeComuna(fila.venta.comuna),
          productos: fila.venta.productos.map((p) => p.descripcion),
        }),
        deConfiguracion: esErrorDeConfiguracion(codigo),
      },
      mensaje: undefined,
    };
  });
}

/** Fila nueva a partir de una venta leída del archivo. */
export function filaDesdeVenta(id: string, venta: VentaImportada): FilaImportada {
  const errores = erroresApiImportada(venta);
  return { id, venta, errores, estado: errores.length > 0 ? "con_errores" : "lista" };
}

/** Reemplaza la venta por la versión corregida. Queda lista para el próximo envío si ya no le falta nada. */
export function corregirFila(fila: FilaImportada, venta: VentaImportada): FilaImportada {
  if (fila.estado === "registrada" || fila.estado === "enviando") return fila;
  return filaDesdeVenta(fila.id, { ...venta, errores: [] });
}

export function tipoArchivo(nombre: string): "xls" | "csv" {
  return nombre.toLowerCase().endsWith(".csv") ? "csv" : "xls";
}

/** Lo que hace el botón de cada carga del historial. */
export function accionCarga(estado: EstadoCarga): string {
  switch (estado) {
    case "procesada":
      return "Ver detalle";
    case "con_errores":
      return "Revisar";
    case "pendiente":
      return "Continuar";
  }
}

/** Las más recientes primero. */
export function ordenarCargas(cargas: CargaVentas[]): CargaVentas[] {
  return [...cargas].sort((a, b) => b.fecha.localeCompare(a.fecha));
}
