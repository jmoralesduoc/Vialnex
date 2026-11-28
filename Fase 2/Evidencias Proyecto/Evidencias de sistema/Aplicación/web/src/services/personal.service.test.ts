import { beforeEach, describe, expect, it, vi } from "vitest";

// Sin red: se prueba qué se le manda a la API y cómo se toman sus respuestas.
const peticion = vi.fn();
vi.mock("../api/cliente", async (original) => ({
  ...(await original<typeof import("../api/cliente")>()),
  peticion: (...args: unknown[]) => peticion(...args),
}));

const { ErrorApi } = await import("../api/cliente");
const { listarPersonalApi } = await import("../api/personal");
const { guardarFicha, obtenerFichaDeUsuario } = await import("./personal.service");

beforeEach(() => peticion.mockReset());

const fichaApi = (extra: Record<string, unknown> = {}) => ({
  id: 7,
  usuarioId: 12,
  nombre: "Pedro Soto",
  activo: true,
  puedeEntrar: true,
  cargo: "Conductor",
  vehiculoHabitual: null,
  ...extra,
});

const datos = { cargo: " Conductor ", licencia: "", licenciaVence: "", vehiculoHabitualId: "3", activo: true };

describe("GET /v2/personal", () => {
  it("separa la ficha (id) de la cuenta (usuarioId)", async () => {
    peticion.mockResolvedValue({
      datos: [
        fichaApi({
          licenciaVence: "2028-03-15T03:00:00.000Z",
          vehiculoHabitual: { id: 3, patente: "KXKR-45", etiqueta: "KXKR-45 · Mercedes · Atego" },
        }),
      ],
    });
    const [p] = await listarPersonalApi();
    expect(p).toMatchObject({
      id: "7",
      usuarioId: "12",
      puedeEntrar: true,
      licenciaVence: "2028-03-15",
      vehiculoHabitual: { id: "3", etiqueta: "KXKR-45 · Mercedes · Atego" },
    });
  });

  it("busca la ficha de una cuenta por usuarioId, no por id", async () => {
    peticion.mockResolvedValue({ datos: [fichaApi({ id: 12, usuarioId: 99 }), fichaApi()] });
    expect((await obtenerFichaDeUsuario("12"))?.id).toBe("7");
  });
});

describe("guardarFicha", () => {
  it("sin ficha la crea con la cuenta y sin nombre ni RUT", async () => {
    peticion.mockResolvedValue(fichaApi({ vehiculoHabitual: { id: 3, patente: "KXKR-45", etiqueta: "KXKR-45" } }));
    const r = await guardarFicha("12", null, datos);
    expect(peticion).toHaveBeenCalledWith("POST", "/v2/personal", {
      cuerpo: { usuario_id: 12, cargo: "Conductor", licencia: null, licencia_vence: null, vehiculo_habitual_id: 3 },
    });
    expect(r.avisoHabitual).toBeUndefined();
  });

  it("avisa si el POST ignoró el camión habitual (sin la petición 24)", async () => {
    peticion.mockResolvedValue(fichaApi());
    expect((await guardarFicha("12", null, datos)).avisoHabitual).toMatch(/petición 24/);
  });

  it("con 409 PERSONAL_YA_EXISTE no falla: modifica la ficha que ya estaba, respetando su estado", async () => {
    peticion
      .mockRejectedValueOnce(new ErrorApi(409, ["Esa cuenta ya tiene ficha de personal."], "PERSONAL_YA_EXISTE"))
      .mockResolvedValueOnce({ datos: [fichaApi({ activo: false })] })
      .mockResolvedValueOnce(fichaApi({ activo: false }));
    const r = await guardarFicha("12", null, datos);
    expect(peticion).toHaveBeenLastCalledWith("PUT", "/v2/personal/7", {
      cuerpo: expect.objectContaining({ cargo: "Conductor", activo: false }),
    });
    expect(r.ficha.id).toBe("7");
  });

  it("con 422 por el camión habitual guarda el resto y avisa", async () => {
    peticion
      .mockRejectedValueOnce(new ErrorApi(422, ["El camión habitual todavía no está disponible."], "DATOS_INVALIDOS"))
      .mockResolvedValueOnce(fichaApi());
    const r = await guardarFicha("12", "7", datos);
    expect(peticion).toHaveBeenLastCalledWith("PUT", "/v2/personal/7", {
      cuerpo: expect.objectContaining({ vehiculo_habitual_id: null }),
    });
    expect(r.avisoHabitual).toBe("El camión habitual todavía no está disponible.");
  });
});
