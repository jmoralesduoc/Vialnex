import { describe, expect, it } from "vitest";
import type { AvisoProveedor, Camion, CamionOperacion, Indisponibilidad, OrdenTransporte, Proveedor, Venta } from "../types";
import { documentosDePrueba } from "./flota.fixture";
import {
  DATOS_AVISOS_VACIOS,
  construirAvisos,
  nivelMaximo,
  nivelPorEspera,
  textoEspera,
  type DatosAvisos,
} from "./avisosNegocio";

const AHORA = new Date("2026-10-20T12:00:00");
const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3_600_000).toISOString();

function venta(id: string, fechaDespacho: string | null = "2026-10-25", vendedorId = "u1"): Venta {
  return { id, estado: "registrada", fechaDespacho, vendedorId } as unknown as Venta;
}

/** Una orden como la devuelve GET /v2/ordenes: el avance lo calcula la base. */
function orden(
  id: string,
  estado: string,
  opciones: { horas?: number; posiciones?: number; cargadas?: number; bodeguero?: string | null; ruta?: string | null } = {},
): OrdenTransporte {
  const { horas = 0, posiciones = 4, cargadas = 0, bodeguero = "b1", ruta = null } = opciones;
  return {
    id: Number(id),
    codigo: `OT-${id}`,
    estado,
    creadaEn: hace(horas),
    rutaCodigo: ruta,
    asignadaA: bodeguero ? { id: bodeguero, nombre: bodeguero, desde: hace(horas) } : null,
    avance: { posiciones, cargadas, pendientes: posiciones - cargadas, excluidas: 0, bultos: posiciones, bultosCargados: cargadas, porcentaje: 0 },
  } as unknown as OrdenTransporte;
}

const datos = (parcial: Partial<DatosAvisos>): DatosAvisos => ({ ...DATOS_AVISOS_VACIOS, ...parcial });
const contexto = (modulos: string[], extra: { usuarioId?: string; esBodeguero?: boolean } = {}) => ({
  modulos,
  usuarioId: extra.usuarioId ?? "u1",
  esBodeguero: extra.esBodeguero ?? false,
  ahora: AHORA,
});

describe("espera", () => {
  it("pasa a urgente a las 8 horas y a crítico a las 24", () => {
    expect([0, 7.9, 8, 23.9, 24, 100].map(nivelPorEspera)).toEqual(["aviso", "aviso", "urgente", "urgente", "critico", "critico"]);
  });

  it("dice la espera en la unidad que se lee mejor", () => {
    expect([0.2, 1, 5, 47, 50].map(textoEspera)).toEqual(["menos de 1 hora", "1 hora", "5 horas", "47 horas", "2 días"]);
  });
});

describe("avisos por módulo: cada área ve solo lo suyo", () => {
  const todo = datos({
    ventas: [venta("v1")],
    ordenes: [orden("1", "en_bodega", { bodeguero: null }), orden("2", "en_bodega", { cargadas: 1 })],
  });

  it("sin módulos no hay avisos", () => {
    expect(construirAvisos(todo, contexto([]))).toEqual([]);
  });

  it("despacho ve ventas sin orden y órdenes sin bodeguero", () => {
    const ids = construirAvisos(todo, contexto(["ordenes"])).map((a) => a.id);
    expect(ids).toEqual(["despacho-ordenes-sin-bodeguero", "despacho-ventas-sin-orden"]);
  });

  it("el vendedor solo ve sus propias ventas esperando", () => {
    const d = datos({ ventas: [venta("v1", null, "u1"), venta("v2", null, "otro")] });
    const avisos = construirAvisos(d, contexto(["ventas"]));
    expect(avisos).toHaveLength(1);
    expect(avisos[0]!.titulo).toContain("1 venta tuya espera");
  });
});

describe("despacho", () => {
  it("sin fecha de registro en la API, dice cuándo se despacha la más próxima", () => {
    const a = construirAvisos(datos({ ventas: [venta("a", "2026-10-28"), venta("b", "2026-10-22")] }), contexto(["ordenes"]))[0]!;
    expect(a).toMatchObject({ nivel: "aviso", detalle: "Falta generar la orden. La más próxima se despacha el 22-10-2026." });
  });

  it("avisa las órdenes sin bodeguero como urgentes", () => {
    const a = construirAvisos(
      datos({ ordenes: [orden("1", "en_bodega", { bodeguero: null }), orden("2", "carga_confirmada", { bodeguero: null })] }),
      contexto(["ordenes"]),
    );
    expect(a.find((x) => x.id === "despacho-ordenes-sin-bodeguero")?.titulo).toBe("1 orden sin bodeguero");
    expect(a.find((x) => x.id === "despacho-ordenes-sin-bodeguero")?.nivel).toBe("urgente");
  });
});

describe("bodega", () => {
  const d = datos({
    ordenes: [
      orden("1", "en_bodega", { bodeguero: "b1" }),
      orden("2", "en_bodega", { bodeguero: "b1", posiciones: 5, cargadas: 3 }),
      orden("3", "en_bodega", { bodeguero: "b1", posiciones: 2, cargadas: 2 }),
      orden("4", "en_bodega", { bodeguero: "b2", posiciones: 4, cargadas: 1 }),
      orden("5", "carga_confirmada", { bodeguero: "b1", posiciones: 2, cargadas: 2 }),
    ],
  });

  it("el bodeguero ve sus órdenes una por una, con su avance", () => {
    const avisos = construirAvisos(d, contexto(["bodega"], { usuarioId: "b1", esBodeguero: true }));
    expect(avisos.map((a) => a.id).sort()).toEqual(["bodega-armando-2", "bodega-confirmar-3", "bodega-nueva-1"]);
    expect(avisos.find((a) => a.id === "bodega-armando-2")).toMatchObject({ titulo: "OT-2: 3 de 5 posiciones cargadas", progreso: { actual: 3, total: 5 } });
    expect(avisos.find((a) => a.id === "bodega-confirmar-3")?.nivel).toBe("urgente");
  });

  it("no ve las órdenes de otro bodeguero", () => {
    const avisos = construirAvisos(d, contexto(["bodega"], { usuarioId: "b2", esBodeguero: true }));
    expect(avisos.map((a) => a.id)).toEqual(["bodega-armando-4"]);
  });

  it("quien no es bodeguero ve el conjunto: posiciones cargadas entre todas y las por confirmar", () => {
    const avisos = construirAvisos(d, contexto(["bodega"]));
    expect(avisos.find((a) => a.id === "bodega-armando")?.progreso).toEqual({ actual: 4, total: 13 });
    expect(avisos.some((a) => a.id === "bodega-por-confirmar")).toBe(true);
  });
});

describe("rutas", () => {
  it("avisa las órdenes sin ruta y sube si ya tienen la carga cerrada", () => {
    const d = datos({
      ordenes: [
        orden("7", "en_bodega", { ruta: "RT-20261022-1" }),
        orden("8", "en_bodega", { ruta: "RUT-003" }),
        orden("9", "en_bodega"),
        orden("10", "carga_confirmada"),
      ],
    });
    const aviso = construirAvisos(d, contexto(["rutas"]))[0]!;
    expect(aviso.titulo).toBe("2 órdenes sin ruta asignada");
    expect(aviso.nivel).toBe("urgente");
    expect(aviso.etiqueta).toBe("Carga lista");
  });

  it("sin órdenes pendientes de ruta no avisa", () => {
    expect(construirAvisos(datos({}), contexto(["rutas"]))).toEqual([]);
  });
});

describe("monitoreo", () => {
  const camion = (patente: string, estado: CamionOperacion["estado"], entregados: number, totales: number, observaciones: string[] = []) =>
    ({ patente, ruta: `Ruta ${patente}`, estado, bultosEntregados: entregados, bultosTotales: totales, observaciones }) as CamionOperacion;

  it("avisa lo que falta cerrar, las fallidas y las observaciones (menos las de documentos)", () => {
    const d = datos({
      operacion: [
        camion("A", "entregado", 10, 10),
        camion("B", "en_ruta", 5, 20, ["Bajo punto de equilibrio", "Revisión técnica vence en 6 días"]),
        camion("C", "en_bodega", 0, 8, ["Revisión técnica vence en 6 días"]),
      ],
      resumen: { entregasFallidas: 2, camionesEnRuta: 1, bultosEntregados: 15, camionesSobreEquilibrio: 0, camionesEnBodega: 1 },
    });
    const avisos = construirAvisos(d, contexto(["monitoreo"]));
    expect(avisos.map((a) => a.id)).toEqual(["monitoreo-fallidas", "monitoreo-cierre-A", "monitoreo-obs-B-Bajo punto de equilibrio"]);
    expect(avisos[0]).toMatchObject({ nivel: "critico", titulo: "2 entregas fallidas hoy" });
    expect(avisos.find((a) => a.id === "monitoreo-cierre-A")?.progreso).toEqual({ actual: 10, total: 10 });
  });
});

describe("flota", () => {
  const proveedor = { id: "p1", nombre: "Fletes SpA" } as Proveedor;
  const camionConDoc = (id: string, fecha: string) =>
    ({ id, patente: id.toUpperCase(), proveedorId: "p1", documentos: documentosDePrueba({ revision_tecnica: fecha, permiso_circulacion: "2027-12-31", seguro: "2027-12-31" }) }) as unknown as Camion;
  const ind = (parcial: Partial<Indisponibilidad>): Indisponibilidad =>
    ({ id: "i1", camionId: "c1", motivo: "falla_mecanica", detalle: "", desde: "2026-10-10", regresoEstimado: null, estado: "vigente", hasta: null, ...parcial }) as Indisponibilidad;
  const base = { camiones: [camionConDoc("c1", "2026-10-01")], proveedores: [proveedor] };

  it("con Disponibilidad, el documento lleva a renovarlo; solo con Flota, a ver la flota", () => {
    const conMant = construirAvisos(datos(base), contexto(["mantenimiento", "flota"])).find((a) => a.id === "flota-doc-c1-revision_tecnica")!;
    expect(conMant.destino).toEqual({ ruta: "/mantenimiento", estado: { renovar: { camionId: "c1", tipo: "revision_tecnica" } } });
    const soloFlota = construirAvisos(datos(base), contexto(["flota"])).find((a) => a.id === "flota-doc-c1-revision_tecnica")!;
    expect(soloFlota.destino).toEqual({ ruta: "/flota" });
    expect(soloFlota.nivel).toBe("critico");
  });

  it("un camión no disponible cuyo regreso estimado ya pasó es urgente", () => {
    const d = datos({ camiones: [camionConDoc("c1", "2027-12-31")], proveedores: [proveedor], indisponibilidades: [ind({ regresoEstimado: "2026-10-18" })] });
    expect(construirAvisos(d, contexto(["mantenimiento"])).find((a) => a.id === "flota-indisponible-i1")).toMatchObject({ nivel: "urgente", etiqueta: "Regreso vencido" });
  });

  it("sin fecha de regreso y con 7 días o más, también es urgente; si no, solo aviso", () => {
    const nivel = (desde: string) =>
      construirAvisos(datos({ camiones: [camionConDoc("c1", "2027-12-31")], proveedores: [proveedor], indisponibilidades: [ind({ desde })] }), contexto(["mantenimiento"])).find((a) => a.id === "flota-indisponible-i1")!.nivel;
    expect([nivel("2026-10-18"), nivel("2026-10-10")]).toEqual(["aviso", "urgente"]);
  });

  it("falta avisar al proveedor; y si ya se le avisó, solo se vuelve a marcar tras 3 días sin respuesta", () => {
    const aviso = (horas: number): AvisoProveedor => ({ id: "a", proveedorId: "p1", medio: "correo", fecha: hace(horas), documentos: 1 });
    const ids = (avisosProveedor: AvisoProveedor[]) =>
      construirAvisos(datos({ ...base, avisosProveedor }), contexto(["mantenimiento"])).map((a) => a.id).filter((id) => id.startsWith("flota-sin"));
    expect(ids([])).toEqual(["flota-sin-avisar-p1"]);
    expect(ids([aviso(10)])).toEqual([]);
    expect(ids([aviso(80)])).toEqual(["flota-sin-respuesta-p1"]);
  });
});

describe("orden y gravedad máxima", () => {
  it("agrupa por área y, dentro de cada una, lo más grave primero", () => {
    const d = datos({
      ventas: [venta("v")],
      ordenes: [orden("1", "en_bodega", { horas: 30, bodeguero: "b1" }), orden("2", "en_bodega", { bodeguero: null })],
    });
    const avisos = construirAvisos(d, contexto(["ordenes", "bodega"], { usuarioId: "b1", esBodeguero: true }));
    expect(avisos.map((a) => a.nivel)).toEqual(["urgente", "aviso", "critico"]);
    expect(nivelMaximo(avisos)).toBe("critico");
    expect(nivelMaximo([])).toBeNull();
  });
});
