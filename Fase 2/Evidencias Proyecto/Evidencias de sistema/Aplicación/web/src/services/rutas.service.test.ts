import { beforeEach, describe, expect, it, vi } from "vitest";

// Sin red: se cuenta cuántas veces se le pide el detalle a la API.
const peticion = vi.fn();
let token: string | null = "sesion-1";
vi.mock("../api/cliente", async (original) => ({
  ...(await original<typeof import("../api/cliente")>()),
  peticion: (...args: unknown[]) => peticion(...args),
  leerToken: () => token,
}));

const { obtenerRuta } = await import("./rutas.service");

const rutaApi = (id: number, estado: string) => ({
  id,
  codigo: `RT-${id}`,
  estado,
  fecha: "2026-11-07",
  vehiculo: { id: 1, patente: "AAAA-11" },
  conductor: null,
  paradas: [],
});

beforeEach(() => {
  peticion.mockReset();
  token = "sesion-1";
});

describe("obtenerRuta: caché de rutas cerradas", () => {
  it("pide una ruta cerrada una sola vez: no cambia nunca", async () => {
    peticion.mockResolvedValue(rutaApi(1, "cerrada"));
    await obtenerRuta(1);
    const segunda = await obtenerRuta(1);
    expect(peticion).toHaveBeenCalledTimes(1);
    expect(segunda.estado).toBe("cerrada");
  });

  it("vuelve a pedir las rutas abiertas cada vez", async () => {
    peticion.mockResolvedValue(rutaApi(2, "en_ruta"));
    await obtenerRuta(2);
    await obtenerRuta(2);
    expect(peticion).toHaveBeenCalledTimes(2);
  });

  it("una ruta que se cierra entre dos lecturas se guarda desde que llega cerrada", async () => {
    peticion.mockResolvedValueOnce(rutaApi(3, "en_ruta")).mockResolvedValue(rutaApi(3, "cerrada"));
    expect((await obtenerRuta(3)).estado).toBe("en_ruta");
    expect((await obtenerRuta(3)).estado).toBe("cerrada");
    await obtenerRuta(3);
    expect(peticion).toHaveBeenCalledTimes(2);
  });

  it("otra sesión no hereda la caché de la anterior", async () => {
    peticion.mockResolvedValue(rutaApi(4, "cerrada"));
    await obtenerRuta(4);
    token = "sesion-2";
    await obtenerRuta(4);
    expect(peticion).toHaveBeenCalledTimes(2);
  });

  it("si la API falla no guarda nada", async () => {
    peticion.mockRejectedValueOnce(new Error("500")).mockResolvedValue(rutaApi(5, "cerrada"));
    await expect(obtenerRuta(5)).rejects.toThrow("500");
    await obtenerRuta(5);
    expect(peticion).toHaveBeenCalledTimes(2);
  });
});
