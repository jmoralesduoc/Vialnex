import type { NuevaVentaApi } from "../api/ventas";
import type { ComunaZona } from "../types";
import { buscarComuna } from "./comunas";

/** Un producto de la venta. Sin precio: lo pone la tarifa de la base al registrarla. */
export interface ProductoImportado {
  descripcion: string;
  cantidad: number;
  largoCm: number;
  anchoCm: number;
  altoCm: number;
  pesoKg: number;
}

/** Una venta del archivo: todas las filas que comparten folio. */
export interface VentaImportada {
  folio: string;
  rutCliente: string;
  /** Va como `cliente` y como `destinatario`. */
  cliente: string;
  direccion: string;
  /** Nombre de la comuna del catálogo si se reconoció; si no, tal como venía (la API decide). */
  comuna: string;
  /** Fecha de despacho en formato YYYY-MM-DD, o "" si no viene. */
  fechaDespacho: string;
  productos: ProductoImportado[];
  avisos: string[];
  /** Problemas de lectura de sus filas; si hay alguno, la venta no se puede enviar. */
  errores: string[];
}

export interface ResultadoImportacion {
  ventas: VentaImportada[];
  /** Avisos que valen para todo el archivo. */
  avisos: string[];
  /** Errores que impiden leer el archivo completo (faltan columnas, no hay filas). */
  errores: string[];
}

type Campo =
  | "folio"
  | "rut"
  | "cliente"
  | "direccion"
  | "comuna"
  | "fecha"
  | "producto"
  | "cantidad"
  | "largo"
  | "ancho"
  | "alto"
  | "peso";

const ALIAS_COLUMNAS: Record<Campo, string[]> = {
  folio: ["folio"],
  rut: ["rutcliente", "rut"],
  cliente: ["cliente", "nombrecliente"],
  direccion: ["direccion"],
  comuna: ["comuna"],
  fecha: ["fechadespacho", "fecha"],
  producto: ["producto", "descripcion"],
  cantidad: ["bultos", "cantidad"],
  largo: ["largocm", "largo"],
  ancho: ["anchocm", "ancho"],
  alto: ["altocm", "alto"],
  peso: ["pesokg", "peso"],
};

/** Columnas que pueden venir en archivos antiguos y no se usan, con el motivo que se le muestra a la persona. */
const COLUMNAS_IGNORADAS: Record<string, string> = {
  zona: "la zona la determina la comuna en la base",
  recargo: "el precio lo calcula la base al registrar la venta",
  patente: "el conductor elige el camión cuando inicia sesión",
};

export const EXTENSIONES_ACEPTADAS = ".xlsx,.csv";

export const PLANTILLA_CSV =
  "folio;rut_cliente;cliente;direccion;comuna;fecha_despacho;producto;bultos;largo_cm;ancho_cm;alto_cm;peso_kg\n" +
  "VT-1050;76.111.222-3;Cliente de ejemplo SpA;Av. Siempre Viva 742;Maipú;2026-10-15;Televisor 55 pulgadas;1;130;18;80;20\n" +
  "VT-1050;76.111.222-3;Cliente de ejemplo SpA;Av. Siempre Viva 742;Maipú;2026-10-15;Soporte de pared;1;60;40;10;4\n" +
  "VT-1051;77.333.444-5;Otro cliente Ltda.;Los Aromos 1234;Ñuñoa;2026-10-15;Microondas;2;48;38;30;14\n";

function normalizar(texto: unknown): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function aTexto(valor: unknown): string {
  if (valor instanceof Date) return "";
  return String(valor ?? "").trim();
}

function aNumero(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const texto = String(valor ?? "").trim().replace(",", ".");
  if (texto === "") return null;
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : null;
}

const dosDigitos = (n: number) => String(n).padStart(2, "0");

/** Acepta YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY o una celda de fecha de Excel. Devuelve YYYY-MM-DD o null. */
function aFechaIso(valor: unknown): string | null {
  if (valor instanceof Date) {
    return `${valor.getUTCFullYear()}-${dosDigitos(valor.getUTCMonth() + 1)}-${dosDigitos(valor.getUTCDate())}`;
  }
  const texto = String(valor ?? "").trim();
  let anio: number, mes: number, dia: number;
  let coincidencia = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (coincidencia) {
    [anio, mes, dia] = [Number(coincidencia[1]), Number(coincidencia[2]), Number(coincidencia[3])];
  } else if ((coincidencia = texto.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/))) {
    [dia, mes, anio] = [Number(coincidencia[1]), Number(coincidencia[2]), Number(coincidencia[3])];
  } else {
    return null;
  }
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null;
  return `${anio}-${dosDigitos(mes)}-${dosDigitos(dia)}`;
}

/** Parsea CSV (separador `,` o `;`, comillas dobles) a una matriz de celdas. */
export function parsearCsv(contenido: string): string[][] {
  const texto = contenido.replace(/^﻿/, "");
  const primeraLinea = texto.split(/\r?\n/, 1)[0] ?? "";
  const separador = (primeraLinea.match(/;/g)?.length ?? 0) > (primeraLinea.match(/,/g)?.length ?? 0) ? ";" : ",";

  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;

  for (let i = 0; i < texto.length; i++) {
    const caracter = texto[i];
    if (entreComillas) {
      if (caracter === '"' && texto[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (caracter === '"') {
        entreComillas = false;
      } else {
        celda += caracter;
      }
    } else if (caracter === '"') {
      entreComillas = true;
    } else if (caracter === separador) {
      fila.push(celda);
      celda = "";
    } else if (caracter === "\n" || caracter === "\r") {
      if (caracter === "\r" && texto[i + 1] === "\n") i++;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = "";
    } else {
      celda += caracter;
    }
  }
  if (celda !== "" || fila.length > 0) {
    fila.push(celda);
    filas.push(fila);
  }
  return filas;
}

/**
 * Convierte las filas de una planilla (primera fila = encabezados) en las ventas del archivo.
 * Cada fila es un producto y las filas que comparten folio son una sola venta con varias líneas; una fila sin
 * folio sigue en la venta de la fila anterior. Los datos de cliente y despacho se toman de la primera fila del
 * folio que los traiga. Solo se revisa que lo obligatorio venga y se pueda leer: el resto lo decide la API.
 */
export function interpretarFilasVentas(filas: unknown[][], comunas: ComunaZona[]): ResultadoImportacion {
  const resultado: ResultadoImportacion = { ventas: [], avisos: [], errores: [] };

  const encabezados = (filas[0] ?? []).map(normalizar);
  const columna = {} as Record<Campo, number>;
  for (const campo of Object.keys(ALIAS_COLUMNAS) as Campo[]) {
    columna[campo] = encabezados.findIndex((e) => ALIAS_COLUMNAS[campo].includes(e));
  }

  if (columna.producto === -1 || columna.cantidad === -1) {
    resultado.errores.push('El archivo debe tener al menos las columnas "producto" y "bultos".');
    return resultado;
  }
  for (const [nombre, motivo] of Object.entries(COLUMNAS_IGNORADAS)) {
    if (encabezados.includes(nombre)) resultado.avisos.push(`La columna «${nombre}» se ignoró: ${motivo}.`);
  }

  const leer = (fila: unknown[], campo: Campo): unknown => (columna[campo] === -1 ? undefined : fila[columna[campo]]);
  const textoDe = (fila: unknown[], campo: Campo) => aTexto(leer(fila, campo));

  const datos = filas
    .slice(1)
    .map((fila, indice) => ({ fila, numeroFila: indice + 2 }))
    .filter(({ fila }) => !fila.every((celda) => aTexto(celda) === ""));

  if (datos.length === 0) {
    resultado.errores.push("El archivo no tiene filas con datos.");
    return resultado;
  }

  // Agrupar por folio: una fila sin folio sigue en la venta anterior.
  const grupos = new Map<string, typeof datos>();
  let folioActual = "";
  for (const dato of datos) {
    const folio = textoDe(dato.fila, "folio");
    if (folio) folioActual = folio;
    const grupo = grupos.get(folioActual);
    if (grupo) grupo.push(dato);
    else grupos.set(folioActual, [dato]);
  }

  for (const [folio, delFolio] of grupos) {
    resultado.ventas.push(interpretarVenta(folio, delFolio));
  }
  return resultado;

  function interpretarVenta(folio: string, delFolio: typeof datos): VentaImportada {
    const venta: VentaImportada = {
      folio,
      rutCliente: "",
      cliente: "",
      direccion: "",
      comuna: "",
      fechaDespacho: "",
      productos: [],
      avisos: [],
      errores: [],
    };

    // Cabecera: primer valor no vacío de cada campo entre las filas del folio.
    const primero = (campo: Campo): string => {
      for (const { fila } of delFolio) {
        const valor = textoDe(fila, campo);
        if (valor) return valor;
      }
      return "";
    };
    const primeroCrudo = (campo: Campo): unknown => {
      for (const { fila } of delFolio) {
        const valor = leer(fila, campo);
        if (valor instanceof Date || aTexto(valor) !== "") return valor;
      }
      return "";
    };

    venta.rutCliente = primero("rut");
    // La API identifica al cliente por RUT y rechaza la venta sin él (CLIENTE_NO_EXISTE). Aquí solo se avisa.
    if (!venta.rutCliente) venta.avisos.push("Falta el RUT del cliente.");
    venta.cliente = primero("cliente");
    venta.direccion = primero("direccion");

    // Una comuna que no está en el catálogo se envía igual: la rechaza la API con su motivo. Aquí solo se avisa.
    const comunaTexto = primero("comuna");
    if (comunaTexto) {
      const encontrada = buscarComuna(comunas, comunaTexto);
      venta.comuna = encontrada?.comuna ?? comunaTexto;
      if (!encontrada) venta.avisos.push(`La comuna "${comunaTexto}" no está en el catálogo.`);
    }

    const fechaCruda = primeroCrudo("fecha");
    if (fechaCruda instanceof Date || aTexto(fechaCruda) !== "") {
      const fecha = aFechaIso(fechaCruda);
      if (fecha) venta.fechaDespacho = fecha;
      else venta.errores.push(`La fecha de despacho "${aTexto(fechaCruda)}" no se puede leer (usa AAAA-MM-DD).`);
    }

    for (const { fila, numeroFila } of delFolio) {
      const descripcion = textoDe(fila, "producto");
      if (!descripcion) {
        venta.errores.push(`Fila ${numeroFila}: falta el producto.`);
        continue;
      }

      const cantidad = aNumero(leer(fila, "cantidad"));
      if (cantidad === null || !Number.isInteger(cantidad) || cantidad < 1) {
        venta.errores.push(`Fila ${numeroFila}: los bultos deben ser un entero mayor o igual a 1.`);
        continue;
      }

      const medidas = {} as Record<"largo" | "ancho" | "alto" | "peso", number>;
      const faltan: string[] = [];
      for (const campo of ["largo", "ancho", "alto", "peso"] as const) {
        const valor = aNumero(leer(fila, campo));
        if (valor === null) faltan.push(campo);
        else medidas[campo] = valor;
      }
      if (faltan.length > 0) {
        venta.errores.push(`Fila ${numeroFila}: falta ${faltan.join(", ")} de "${descripcion}".`);
        continue;
      }

      venta.productos.push({
        descripcion,
        cantidad,
        largoCm: medidas.largo,
        anchoCm: medidas.ancho,
        altoCm: medidas.alto,
        pesoKg: medidas.peso,
      });
    }

    return venta;
  }
}

/**
 * Lo que impide enviar la venta: errores de lectura de sus filas y campos obligatorios vacíos. Una lista vacía
 * significa que se puede enviar; si la API la rechaza igual, el motivo llega en la respuesta.
 */
export function erroresApiImportada(venta: VentaImportada): string[] {
  const errores = [...venta.errores];
  // El folio es la clave con que la API informa qué entró y qué no.
  if (!venta.folio) errores.push("Falta el folio.");
  if (venta.productos.length === 0 && venta.errores.length === 0) errores.push("No tiene productos.");
  if (!venta.cliente) errores.push("Falta el cliente.");
  if (!venta.direccion) errores.push("Falta la dirección.");
  if (!venta.comuna) errores.push("Falta la comuna.");
  if (!venta.fechaDespacho && !venta.errores.some((e) => e.startsWith("La fecha"))) {
    errores.push("Falta la fecha de despacho.");
  }
  return errores;
}

/** El cuerpo que espera la API. El cliente del archivo es también el destinatario. Sin precio. */
export function ventaParaApi(venta: VentaImportada): NuevaVentaApi {
  return {
    folio: venta.folio,
    ...(venta.rutCliente ? { rut_cliente: venta.rutCliente } : {}),
    cliente: venta.cliente,
    destinatario: venta.cliente,
    direccion: venta.direccion,
    comuna: venta.comuna,
    fecha_despacho: venta.fechaDespacho,
    productos: venta.productos.map((p) => ({
      descripcion: p.descripcion,
      cantidad: p.cantidad,
      largo_cm: p.largoCm,
      ancho_cm: p.anchoCm,
      alto_cm: p.altoCm,
      peso_kg: p.pesoKg,
    })),
  };
}

/** UTF-8 si es válido; si no, Windows-1252 (lo que suele guardar Excel como "CSV"). */
function decodificarCsv(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

export async function leerArchivoVenta(archivo: File, comunas: ComunaZona[]): Promise<ResultadoImportacion> {
  const nombre = archivo.name.toLowerCase();

  if (nombre.endsWith(".csv")) {
    return interpretarFilasVentas(parsearCsv(decodificarCsv(await archivo.arrayBuffer())), comunas);
  }
  if (nombre.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    return interpretarFilasVentas(await readSheet(archivo), comunas);
  }
  return { ventas: [], avisos: [], errores: ["Formato no soportado. Usa un archivo .xlsx o .csv."] };
}
