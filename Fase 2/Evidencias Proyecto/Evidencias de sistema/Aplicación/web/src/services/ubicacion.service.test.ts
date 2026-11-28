import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Sin red: se reemplaza el cliente y se mira qué le pide el servicio.
const peticion = vi.fn();
vi.mock("../api/cliente", async (original) => ({
  ...(await original<typeof import("../api/cliente")>()),
  peticion: (...args: unknown[]) => peticion(...args),
  leerToken: () => "sesion-1",
}));

const { listarUbicaciones } = await import("./ubicacion.service");

const filaApi = {
  patente: "AAAA-11",
  rutaId: 7,
  lat: -33.45,
  lng: -70.66,
  velocidadKmh: null,
  registradaEn: "2026-11-25T12:00:00.000Z",
};

/** `/dev/ubicaciones` del servidor de Vite: sin celular conectado responde una lista vacía. */
function servidorDev(celular: unknown[]) {
  const fetchFalso = vi.fn().mockResolvedValue(new Response(JSON.stringify(celular), { status: 200 }));
  vi.stubGlobal("fetch", fetchFalso);
  return fetchFalso;
}

beforeEach(() => {
  peticion.mockReset();
  servidorDev([]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("listarUbicaciones", () => {
  it("pide GET /v2/rutas/ubicaciones al cliente de la API y rotula el origen «api»", async () => {
    peticion.mockResolvedValue([filaApi]);
    const resultado = await listarUbicaciones();
    expect(peticion).toHaveBeenCalledWith("GET", "/v2/rutas/ubicaciones");
    expect(resultado).toEqual({ ubicaciones: [filaApi], origen: "api" });
  });

  it("descarta las rutas abiertas que todavía no mandaron posición (lat, lng y registradaEn en null)", async () => {
    peticion.mockResolvedValue([
      filaApi,
      { patente: "BBBB-22", rutaId: 8, lat: null, lng: null, velocidadKmh: null, registradaEn: null },
    ]);
    const { ubicaciones } = await listarUbicaciones();
    expect(ubicaciones.map((u) => u.patente)).toEqual(["AAAA-11"]);
  });

  it("sin camiones con ruta abierta devuelve una lista vacía, igual con origen «api»", async () => {
    peticion.mockResolvedValue([]);
    expect(await listarUbicaciones()).toEqual({ ubicaciones: [], origen: "api" });
  });

  it("un error de la API se propaga: el hook lo muestra como falla y conserva lo último", async () => {
    peticion.mockRejectedValue(new Error("403"));
    await expect(listarUbicaciones()).rejects.toThrow("403");
  });

  it("en desarrollo, si un celular envía su posición a /dev/ubicaciones, se muestra esa y no se consulta la API", async () => {
    const fetchFalso = servidorDev([
      { lat: -33.4, lng: -70.6, velocidadKmh: 30, registradaEn: "2026-11-25T12:00:00.000Z" },
    ]);
    const resultado = await listarUbicaciones();
    expect(fetchFalso).toHaveBeenCalledWith("/dev/ubicaciones");
    expect(peticion).not.toHaveBeenCalled();
    expect(resultado.origen).toBe("prueba");
    expect(resultado.ubicaciones).toEqual([
      { lat: -33.4, lng: -70.6, velocidadKmh: 30, registradaEn: "2026-11-25T12:00:00.000Z", patente: "CELULAR", rutaId: null },
    ]);
  });

  it("en desarrollo, si /dev/ubicaciones falla, se consulta la API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sin servidor")));
    peticion.mockResolvedValue([filaApi]);
    expect((await listarUbicaciones()).origen).toBe("api");
  });
});
