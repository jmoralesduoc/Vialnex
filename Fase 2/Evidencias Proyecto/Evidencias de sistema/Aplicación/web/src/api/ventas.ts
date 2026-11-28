import type { Venta } from "../types";
import { peticion } from "./cliente";

/** Un producto de la venta. Las cuatro medidas son obligatorias: con ellas la base elige el tramo. */
export interface ProductoVentaApi {
  descripcion: string;
  cantidad: number;
  largo_cm: number;
  ancho_cm: number;
  alto_cm: number;
  peso_kg: number;
}

/** Lo que acepta `POST /v2/ventas`. No lleva precio: lo calcula la base al registrarla. */
export interface NuevaVentaApi {
  /** El cliente se identifica por RUT y se crea si no existía. */
  rut_cliente?: string;
  cliente?: string;
  destinatario: string;
  direccion: string;
  /** Nombre de la comuna; la base la busca en su catálogo y de ahí saca la zona. */
  comuna: string;
  /** YYYY-MM-DD */
  fecha_despacho: string;
  telefono?: string;
  /** HH:MM */
  ventana_desde?: string;
  ventana_hasta?: string;
  folio?: string;
  productos: ProductoVentaApi[];
}

export interface LineaVentaApi {
  id: number;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
}

/** Respuesta de `POST /v2/ventas`. `neto` y `precioUnitario` son los que se muestran; no se recalculan. */
export interface VentaApi {
  id: number;
  estado: string;
  cliente: { nombre: string; rut: string | null } | null;
  comuna: string;
  zona: string;
  neto: number;
  lineas: LineaVentaApi[];
}

export interface VentaCreadaEnCargaApi {
  folio: string;
  venta_id: number;
  lineas: number;
  neto: number;
}

export interface ErrorCargaApi {
  folio: string;
  motivo: string;
  codigo: string;
}

/** Respuesta de `POST /v2/ventas/carga`: cada venta se procesa por separado y las correctas entran igual. */
export interface ResultadoCargaApi {
  recibidas: number;
  creadas: number;
  rechazadas: number;
  neto: number;
  ventas: VentaCreadaEnCargaApi[];
  errores: ErrorCargaApi[];
}

export interface FiltrosVentasApi {
  /** Solo las que esperan que se les genere la orden de transporte. */
  sin_orden?: boolean;
  /** Solo las del vendedor de la sesión (la API lo resuelve con el token). */
  mias?: boolean;
  estado?: string;
  cliente?: string;
}

type Registro = Record<string, unknown>;

/** Primer campo presente entre varios nombres posibles. */
function leer(objeto: Registro, ...nombres: string[]): unknown {
  for (const nombre of nombres) {
    if (objeto[nombre] !== undefined && objeto[nombre] !== null) return objeto[nombre];
  }
  return null;
}

function texto(objeto: Registro, ...nombres: string[]): string | null {
  const valor = leer(objeto, ...nombres);
  return valor === null ? null : String(valor);
}

/**
 * El detalle (`GET /v2/ventas/:id`, `POST /v2/ventas`) y el listado (`GET /v2/ventas`) no tienen la misma forma:
 * en el listado `cliente` es texto, `rut` va aparte y `lineas` es la cantidad de líneas, no el arreglo.
 */
export function ventaDesdeApi(crudo: VentaApi): Venta {
  const v = crudo as unknown as Registro;
  const cliente = leer(v, "cliente");
  const vendedor = leer(v, "vendedor") as Registro | null;
  const lineas = leer(v, "lineas");
  const detalle = Array.isArray(lineas) ? (lineas as Registro[]) : null;
  return {
    id: Number(v.id),
    estado: String(v.estado ?? ""),
    cliente:
      typeof cliente === "object" && cliente !== null
        ? { nombre: texto(cliente as Registro, "nombre") ?? "", rut: texto(cliente as Registro, "rut") }
        : { nombre: cliente === null ? "" : String(cliente), rut: texto(v, "rut") },
    destinatario: texto(v, "destinatario"),
    direccion: texto(v, "direccion"),
    comuna: texto(v, "comuna") ?? "",
    zona: texto(v, "zona") ?? "",
    fechaDespacho: texto(v, "fechaDespacho", "fecha_despacho")?.slice(0, 10) ?? null,
    telefono: texto(v, "telefono"),
    ventanaDesde: texto(v, "ventanaDesde", "ventana_desde")?.slice(0, 5) ?? null,
    ventanaHasta: texto(v, "ventanaHasta", "ventana_hasta")?.slice(0, 5) ?? null,
    observaciones: texto(v, "observaciones"),
    neto: Number(v.neto ?? 0),
    cantidadLineas: detalle ? detalle.length : Number(lineas ?? 0),
    lineas: (detalle ?? []).map((l) => ({
      id: Number(l.id),
      descripcion: texto(l, "descripcion") ?? "",
      cantidad: Number(l.cantidad ?? 0),
      precioUnitario: Number(leer(l, "precioUnitario", "precio_unitario") ?? 0),
    })),
    orden: texto(v, "orden"),
    vendedorId: vendedor ? texto(vendedor, "id") : null,
  };
}

export async function obtenerVentaApi(id: number): Promise<Venta> {
  return ventaDesdeApi(await peticion<VentaApi>("GET", `/v2/ventas/${id}`));
}

export async function crearVentaApi(venta: NuevaVentaApi): Promise<Venta> {
  return ventaDesdeApi(await peticion<VentaApi>("POST", "/v2/ventas", { cuerpo: venta }));
}

export function cargarVentasApi(ventas: NuevaVentaApi[]): Promise<ResultadoCargaApi> {
  return peticion<ResultadoCargaApi>("POST", "/v2/ventas/carga", { cuerpo: { ventas } });
}

/**
 * Lo que se manda al anular una venta. La base guarda quién la anuló y cuándo con el token; la web solo manda el porqué.
 * OJO: el contrato (`POST /v2/ventas/:id/anular`, campos `motivo` y `detalle`) no está en la documentación de la API
 * que tiene este proyecto, se supuso. Confirmarlo con quien mantiene la API; este es el único lugar donde cambiarlo.
 */
export interface AnulacionVentaApi {
  motivo: string;
  detalle?: string;
}

export async function anularVentaApi(id: number, anulacion: AnulacionVentaApi): Promise<Venta> {
  return ventaDesdeApi(await peticion<VentaApi>("POST", `/v2/ventas/${id}/anular`, { cuerpo: anulacion }));
}

export async function listarVentasApi(filtros: FiltrosVentasApi = {}): Promise<Venta[]> {
  const respuesta = await peticion<{ datos: VentaApi[] }>("GET", "/v2/ventas", { consulta: { ...filtros } });
  return respuesta.datos.map(ventaDesdeApi);
}
