import { describe, expect, it } from "vitest";
import { COMUNAS_DE_PRUEBA } from "./comunas.fixture";
import { PLANTILLA_CSV, erroresApiImportada, interpretarFilasVentas, parsearCsv, ventaParaApi } from "./importarVenta";

const interpretar = (filas: unknown[][]) => interpretarFilasVentas(filas, COMUNAS_DE_PRUEBA);

const ENCABEZADOS = [
  "folio", "rut_cliente", "cliente", "direccion", "comuna", "fecha_despacho",
  "producto", "bultos", "largo_cm", "ancho_cm", "alto_cm", "peso_kg",
];
const fila = (folio: string, producto: string, comuna = "Maipú") => [
  folio, "76.000.000-0", "Comercial Los Andes SpA", "Av. Pedro de Valdivia 1234", comuna, "2026-10-25",
  producto, 1, 70, 65, 85, 62,
];

describe("parsearCsv", () => {
  it("detecta el separador punto y coma y respeta comillas", () => {
    expect(parsearCsv('producto;bultos\r\n"TV LED 65"" ";2\r\n')).toEqual([
      ["producto", "bultos"],
      ['TV LED 65" ', "2"],
    ]);
  });
});

describe("interpretarFilasVentas", () => {
  it("lee la plantilla: las filas con el mismo folio son una venta con varias líneas", () => {
    const { ventas, avisos, errores } = interpretar(parsearCsv(PLANTILLA_CSV));

    expect(errores).toEqual([]);
    expect(avisos).toEqual([]);
    expect(ventas.map((v) => [v.folio, v.productos.length])).toEqual([
      ["VT-1050", 2],
      ["VT-1051", 1],
    ]);
    expect(ventas[0]).toMatchObject({
      rutCliente: "76.111.222-3",
      cliente: "Cliente de ejemplo SpA",
      direccion: "Av. Siempre Viva 742",
      comuna: "Maipú",
      fechaDespacho: "2026-10-15",
    });
    expect(ventas[0]!.productos[0]).toEqual({
      descripcion: "Televisor 55 pulgadas",
      cantidad: 1,
      largoCm: 130,
      anchoCm: 18,
      altoCm: 80,
      pesoKg: 20,
    });
    expect(ventas.map(erroresApiImportada)).toEqual([[], []]);
  });

  it("agrupa por folio aunque las filas no estén seguidas, y una fila sin folio sigue en la anterior", () => {
    const filas = [ENCABEZADOS, fila("A-1", "Velador"), [...fila("", "Microondas")], fila("B-2", "Horno"), fila("A-1", "Lámpara")];
    const { ventas } = interpretar(filas);
    expect(ventas.map((v) => v.folio)).toEqual(["A-1", "B-2"]);
    expect(ventas[0]!.productos.map((p) => p.descripcion)).toEqual(["Velador", "Microondas", "Lámpara"]);
  });

  it("un CSV de 5 ventas da 5 ventas listas para enviar", () => {
    const filas = [ENCABEZADOS, ...["VT-1", "VT-2", "VT-3", "VT-4", "VT-5"].flatMap((f) => [fila(f, "Caja"), fila(f, "Bolso")])];
    const { ventas } = interpretar(filas);
    expect(ventas).toHaveLength(5);
    expect(ventas.every((v) => v.productos.length === 2 && erroresApiImportada(v).length === 0)).toBe(true);
  });

  it("ignora la columna zona y lo avisa: la zona la decide la comuna en la base", () => {
    const { ventas, avisos } = interpretar([[...ENCABEZADOS, "zona"], [...fila("A-1", "Caja"), "REGION"]]);
    expect(ventas[0]).not.toHaveProperty("zona");
    expect(avisos).toEqual([expect.stringContaining("«zona»")]);
  });

  it("ignora el recargo: el precio no viene del archivo", () => {
    const { avisos } = interpretar([[...ENCABEZADOS, "recargo"], [...fila("A-1", "Caja"), "1500"]]);
    expect(avisos).toEqual([expect.stringContaining("«recargo»")]);
  });

  it("reconoce la comuna con cualquier mayúscula o tilde y la deja con el nombre del catálogo", () => {
    const nombres = ["maipu", "ESTACIÓN CENTRAL", "Penalolen", "  Independencia "];
    const { ventas } = interpretar([ENCABEZADOS, ...nombres.map((n, i) => fila(`F${i}`, "Caja", n))]);
    expect(ventas.map((v) => v.comuna)).toEqual(["Maipú", "Estación Central", "Peñalolén", "Independencia"]);
    expect(ventas.every((v) => v.avisos.length === 0)).toBe(true);
  });

  it("una comuna mal escrita solo avisa: se envía igual y la rechaza la API", () => {
    const { ventas } = interpretar([ENCABEZADOS, fila("A-1", "Caja", "Maipuu")]);
    expect(ventas[0]!.comuna).toBe("Maipuu");
    expect(ventas[0]!.avisos).toEqual([expect.stringContaining("Maipuu")]);
    expect(erroresApiImportada(ventas[0]!)).toEqual([]);
  });

  it("interpreta fechas en formatos habituales y celdas de Excel", () => {
    const conTexto = interpretar([["producto", "bultos", "fecha_despacho"], ["Velador", 1, "15/10/2026"]]);
    expect(conTexto.ventas[0]!.fechaDespacho).toBe("2026-10-15");
    const conCelda = interpretar([["producto", "bultos", "fecha_despacho"], ["Velador", 1, new Date(Date.UTC(2026, 9, 15))]]);
    expect(conCelda.ventas[0]!.fechaDespacho).toBe("2026-10-15");
  });

  it("exige las cuatro medidas de cada producto y bultos enteros", () => {
    const { ventas } = interpretar([
      ["producto", "bultos", "largo_cm", "ancho_cm", "alto_cm", "peso_kg"],
      ["Microondas", 3, 48, 38, 30, 14],
      ["Bicicleta", 1, 180, "", 100, ""],
      ["Horno", 0, 60, 55, 40, 20],
    ]);
    expect(ventas[0]!.productos).toHaveLength(1);
    expect(ventas[0]!.errores).toEqual([
      'Fila 3: falta ancho, peso de "Bicicleta".',
      "Fila 4: los bultos deben ser un entero mayor o igual a 1.",
    ]);
  });

  it("falla si faltan las columnas obligatorias o no hay filas", () => {
    expect(interpretar([["nombre", "color"], ["Velador", "rojo"]])).toMatchObject({ ventas: [], errores: [expect.any(String)] });
    expect(interpretar([["producto", "bultos"]])).toMatchObject({ ventas: [], errores: ["El archivo no tiene filas con datos."] });
  });
});

describe("erroresApiImportada", () => {
  it("lista los campos obligatorios vacíos", () => {
    const { ventas } = interpretar([["producto", "bultos", "largo_cm", "ancho_cm", "alto_cm", "peso_kg"], ["Velador", 1, 1, 1, 1, 1]]);
    expect(erroresApiImportada(ventas[0]!)).toEqual([
      "Falta el folio.",
      "Falta el cliente.",
      "Falta la dirección.",
      "Falta la comuna.",
      "Falta la fecha de despacho.",
    ]);
  });

  it("incluye los errores de lectura de sus filas", () => {
    const { ventas } = interpretar([ENCABEZADOS, fila("A-1", "Caja"), ["A-1", "", "", "", "", "", "Velador", 0, 1, 1, 1, 1]]);
    expect(erroresApiImportada(ventas[0]!)).toEqual(["Fila 3: los bultos deben ser un entero mayor o igual a 1."]);
  });
});

describe("ventaParaApi", () => {
  it("arma el cuerpo del contrato: el cliente es también el destinatario y no va ningún precio", () => {
    const { ventas } = interpretar([ENCABEZADOS, fila("VT-03000", "Lavadora 9 kg")]);
    expect(ventaParaApi(ventas[0]!)).toEqual({
      folio: "VT-03000",
      rut_cliente: "76.000.000-0",
      cliente: "Comercial Los Andes SpA",
      destinatario: "Comercial Los Andes SpA",
      direccion: "Av. Pedro de Valdivia 1234",
      comuna: "Maipú",
      fecha_despacho: "2026-10-25",
      productos: [{ descripcion: "Lavadora 9 kg", cantidad: 1, largo_cm: 70, ancho_cm: 65, alto_cm: 85, peso_kg: 62 }],
    });
  });

  it("no manda rut_cliente si viene vacío", () => {
    const { ventas } = interpretar([ENCABEZADOS, ["A-1", "", "Cliente", "Calle 1", "Maipú", "2026-10-25", "Caja", 1, 1, 1, 1, 1]]);
    expect(ventaParaApi(ventas[0]!)).not.toHaveProperty("rut_cliente");
  });
});
