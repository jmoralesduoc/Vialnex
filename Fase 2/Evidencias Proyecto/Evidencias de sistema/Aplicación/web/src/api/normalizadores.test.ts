import { beforeEach, describe, expect, it, vi } from "vitest";

// Sin red ni variables de entorno: se prueba solo cómo se leen las respuestas.
const peticion = vi.fn();
vi.mock("./cliente", () => ({ peticion: (...args: unknown[]) => peticion(...args) }));

const { ventaDesdeApi } = await import("./ventas");
const { generarOrdenApi, listarOrdenesApi, obtenerOrdenApi } = await import("./ordenes");

beforeEach(() => peticion.mockReset());

describe("ventaDesdeApi", () => {
  it("lee el detalle (GET /v2/ventas/:id): cliente como objeto y líneas con su precio", () => {
    const venta = ventaDesdeApi({
      id: 41,
      estado: "registrada",
      cliente: { nombre: "Comercial Los Andes SpA", rut: "76.000.000-0" },
      destinatario: "Juan Pérez",
      direccion: "Av. Pedro de Valdivia 1234",
      comuna: "Maipú",
      zona: "RM urbana",
      fechaDespacho: "2026-10-25T03:00:00.000Z",
      ventanaDesde: "09:00:00",
      vendedor: { id: 7, nombre: "Ana" },
      neto: 24960,
      lineas: [{ id: 97, descripcion: "Lavadora 9 kg", cantidad: 1, precioUnitario: 8990, largoCm: 70 }],
    } as never);
    expect(venta).toMatchObject({
      cliente: { nombre: "Comercial Los Andes SpA", rut: "76.000.000-0" },
      fechaDespacho: "2026-10-25",
      ventanaDesde: "09:00",
      vendedorId: "7",
      cantidadLineas: 1,
      lineas: [{ id: 97, descripcion: "Lavadora 9 kg", cantidad: 1, precioUnitario: 8990 }],
    });
  });

  it("lee el listado (GET /v2/ventas): cliente es texto, rut va aparte y lineas es un número", () => {
    const venta = ventaDesdeApi({
      id: 41,
      estado: "confirmada",
      cliente: "Comercial Los Andes SpA",
      rut: "76.000.000-0",
      vendedor: { id: 7, nombre: "Ana" },
      comuna: "Maipú",
      zona: "RM urbana",
      lineas: 5,
      neto: 24960,
      orden: "OT-41",
    } as never);
    expect(venta).toMatchObject({
      cliente: { nombre: "Comercial Los Andes SpA", rut: "76.000.000-0" },
      cantidadLineas: 5,
      lineas: [],
      orden: "OT-41",
      vendedorId: "7",
    });
  });
});

describe("órdenes", () => {
  it("devuelve los códigos de barra de la orden recién generada", async () => {
    peticion.mockResolvedValue({
      id: 12, codigo: "OT-41", estado: "en_bodega", guia: "GD-0041", posiciones: 1, venta_id: 41,
      codigos: [{ posicion_id: 88, descripcion: "Lavadora 9 kg", codigo_barras: "7800000410006" }],
    });
    const orden = await generarOrdenApi(41);
    expect(peticion).toHaveBeenCalledWith("POST", "/v2/ordenes", { cuerpo: { venta_id: 41 } });
    expect(orden.codigos).toEqual([{ posicionId: 88, descripcion: "Lavadora 9 kg", codigoBarras: "7800000410006" }]);
  });

  it("lee el listado con el bodeguero asignado y el avance", async () => {
    peticion.mockResolvedValue({
      total: 1,
      datos: [{
        id: 12, codigo: "OT-41", estado: "en_bodega", creada_en: "2026-10-21T13:00:00.000Z",
        asignadaA: { id: 7, nombre: "Pedro", desde: "2026-10-21T14:00:00.000Z" },
        vehiculoCarga: null, rutaCodigo: null,
        avance: { posiciones: 5, cargadas: 2, pendientes: 3, excluidas: 0, bultos: 7, bultosCargados: 3, porcentaje: 40 },
      }],
    });
    const { datos } = await listarOrdenesApi({ estado: "en_bodega" });
    expect(datos[0]).toMatchObject({ id: 12, asignadaA: { id: "7", nombre: "Pedro" }, avance: { cargadas: 2, porcentaje: 40 } });
  });

  it("lee el detalle con guías y posiciones", async () => {
    peticion.mockResolvedValue({
      id: 12, codigo: "OT-41", estado: "en_bodega", creada_en: "2026-10-21T13:00:00.000Z", avance: {},
      guias: [{ id: 3, numero: "GD-0041", venta_id: 41, cliente: "Comercial", comuna_destino: "Maipú", ventana_desde: "09:00:00" }],
      posiciones: [{ id: 88, guia_numero: "GD-0041", codigo_barras: "7800000410006", cantidad_bultos: 2, estado: "pendiente", descripcion: "Lavadora" }],
    });
    const orden = await obtenerOrdenApi("OT-41");
    expect(peticion).toHaveBeenCalledWith("GET", "/v2/ordenes/OT-41");
    expect(orden.guias[0]).toMatchObject({ ventaId: 41, comuna: "Maipú", ventanaDesde: "09:00" });
    expect(orden.posiciones[0]).toMatchObject({ id: 88, codigoBarras: "7800000410006", cantidadBultos: 2, estado: "pendiente" });
  });
});
