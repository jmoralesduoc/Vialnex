import { describe, expect, it } from "vitest";
import { armarMonitoreo, fechaLocal, type DatosMonitoreo } from "./monitoreo";
import type { ComunaZona, DetalleRuta, EntregaParada, OrdenTransporte, ParadaRuta } from "../types";

const HOY = "2026-11-07";
// Construidas en hora local para que la prueba no dependa de la zona horaria del equipo.
const ESTA_MANANA = new Date(2026, 10, 7, 10, 30).toISOString();
const AYER = new Date(2026, 10, 6, 18, 0).toISOString();

const COMUNAS: ComunaZona[] = [
  { comuna: "Maipú", clave: "maipu", zonaNombre: "RM urbana" },
  { comuna: "Puente Alto", clave: "puente alto", zonaNombre: "RM periférica" },
];

function entrega(resultado: EntregaParada["resultado"], ocurridoEn = ESTA_MANANA, motivo: string | null = null): EntregaParada {
  return { resultado, ocurridoEn, fotoUrl: null, firmaUrl: null, observacion: null, motivo, registradaPor: "Conductor" };
}

function parada(secuencia: number, ordenId: number, comuna: string, e: EntregaParada | null = null): ParadaRuta {
  return {
    id: secuencia * 100 + ordenId,
    secuencia,
    resuelta: e !== null,
    entregada: e?.resultado === "entregada",
    guia: null,
    orden: { id: ordenId, codigo: `OT-${ordenId}` },
    destinatario: null,
    direccion: null,
    comuna,
    telefono: null,
    ventanaDesde: null,
    ventanaHasta: null,
    entrega: e,
  };
}

function ruta(id: number, patente: string, estado: DetalleRuta["estado"], paradas: ParadaRuta[]): DetalleRuta {
  return {
    id,
    codigo: `RT-${id}`,
    estado,
    fecha: HOY,
    vehiculo: { id, patente },
    conductor: null,
    salidaEn: null,
    cierreEn: null,
    paradas,
  };
}

function orden(id: number, estado: string, bultos: number, patente: string | null = null): OrdenTransporte {
  return {
    id,
    codigo: `OT-${id}`,
    estado,
    creadaEn: HOY,
    cargaConfirmadaEn: null,
    rutaCodigo: null,
    ordenOrigenCodigo: null,
    vehiculoCarga: patente ? { id: 1, patente } : null,
    asignadaA: null,
    avance: { posiciones: 1, cargadas: 1, pendientes: 0, excluidas: 0, bultos, bultosCargados: bultos, porcentaje: 100 },
  };
}

function datos(parcial: Partial<DatosMonitoreo>): DatosMonitoreo {
  return { abiertas: [], cerradas: [], ordenesPorRuta: new Map(), ordenesSinSalir: [], comunas: COMUNAS, hoy: HOY, ...parcial };
}

describe("armarMonitoreo", () => {
  // Una ruta en curso con una parada entregada, una fallida y una sin resolver.
  const enCurso = ruta(1, "AAAA-11", "en_ruta", [
    parada(1, 11, "Maipú", entrega("entregada")),
    parada(2, 12, "Puente Alto", entrega("fallida", ESTA_MANANA, "Cliente ausente")),
    parada(3, 13, "Maipú"),
  ]);
  const ordenesEnCurso = new Map([[1, [orden(11, "cerrada", 10), orden(12, "en_ruta", 5), orden(13, "en_ruta", 7)]]]);

  it("arma el camión de una ruta en curso con entregada, fallida y sin resolver", () => {
    const { camiones, resumen } = armarMonitoreo(datos({ abiertas: [enCurso], ordenesPorRuta: ordenesEnCurso }));
    expect(camiones).toEqual([
      {
        patente: "AAAA-11",
        ruta: "RT-1",
        zona: "RM urbana",
        bultosEntregados: 10,
        bultosTotales: 22,
        estado: "en_ruta",
        observaciones: ["1 no entregada · Cliente ausente"],
      },
    ]);
    expect(resumen).toEqual({
      camionesEnRuta: 1,
      camionesEnBodega: 0,
      bultosEntregados: 10,
      entregasFallidas: 1,
      camionesSobreEquilibrio: 0,
    });
  });

  it("marca «entregado» la ruta en curso con todas sus paradas resueltas: falta que despacho la cierre", () => {
    const resuelta = ruta(2, "BBBB-22", "en_ruta", [
      parada(1, 21, "Maipú", entrega("entregada")),
      parada(2, 22, "Maipú", entrega("fallida", ESTA_MANANA, "Dirección incorrecta")),
    ]);
    const { camiones, resumen } = armarMonitoreo(datos({ abiertas: [resuelta] }));
    expect(camiones[0]?.estado).toBe("entregado");
    // Sigue en la calle hasta que se cierre: cuenta como en ruta.
    expect(resumen.camionesEnRuta).toBe(1);
  });

  it("agrupa las observaciones por motivo, y una fallida sin motivo no queda en blanco", () => {
    const r = ruta(3, "CCCC-33", "en_ruta", [
      parada(1, 31, "Maipú", entrega("fallida", ESTA_MANANA, "Cliente ausente")),
      parada(2, 32, "Maipú", entrega("fallida", ESTA_MANANA, "Cliente ausente")),
      parada(3, 33, "Maipú", entrega("fallida", ESTA_MANANA, null)),
    ]);
    expect(armarMonitoreo(datos({ abiertas: [r] })).camiones[0]?.observaciones).toEqual([
      "2 no entregadas · Cliente ausente",
      "1 no entregada · sin motivo",
    ]);
  });

  it("una ruta planificada deja el camión en bodega, con los bultos de sus órdenes buscados por id", () => {
    const planificada = ruta(4, "DDDD-44", "planificada", [parada(1, 41, "Maipú"), parada(2, 42, "Maipú")]);
    const { camiones } = armarMonitoreo(
      datos({ abiertas: [planificada], ordenesSinSalir: [orden(41, "carga_confirmada", 12), orden(42, "carga_confirmada", 8)] }),
    );
    expect(camiones[0]).toMatchObject({ estado: "en_bodega", bultosEntregados: 0, bultosTotales: 20, ruta: "RT-4" });
  });

  it("muestra los camiones que cargan órdenes sin ruta, sin repetir las que ya están en una ruta planificada", () => {
    const planificada = ruta(5, "EEEE-55", "planificada", [parada(1, 51, "Maipú")]);
    const { camiones, resumen } = armarMonitoreo(
      datos({
        abiertas: [planificada],
        ordenesSinSalir: [
          // Está en la ruta planificada aunque la API todavía no le haya puesto ruta_id: no es un camión «sin ruta».
          orden(51, "en_bodega", 6, "EEEE-55"),
          orden(52, "en_bodega", 4, "FFFF-66"),
          orden(53, "carga_parcial", 3, "FFFF-66"),
          // Todavía sin camión elegido: no hay a quién mostrar.
          orden(54, "en_bodega", 9),
          // Carga confirmada y sin ruta: no está entre los estados «en bodega» que se decidió mostrar.
          orden(55, "carga_confirmada", 9, "GGGG-77"),
        ],
      }),
    );
    expect(camiones.map((c) => [c.patente, c.ruta, c.bultosTotales])).toEqual([
      ["EEEE-55", "RT-5", 6],
      ["FFFF-66", "Sin ruta", 7],
    ]);
    expect(resumen.camionesEnBodega).toBe(2);
  });

  it("si un camión tiene una ruta en curso y otra planificada, aparece una sola vez, con la que está haciendo", () => {
    const manana = ruta(7, "AAAA-11", "planificada", [parada(1, 71, "Maipú")]);
    const { camiones } = armarMonitoreo(datos({ abiertas: [manana, enCurso], ordenesPorRuta: ordenesEnCurso }));
    expect(camiones).toHaveLength(1);
    expect(camiones[0]).toMatchObject({ ruta: "RT-1", estado: "en_ruta" });
  });

  it("cuenta las fallidas por la fecha de la entrega: las de hoy, también en rutas ya cerradas; las de ayer, no", () => {
    const cerradaHoy = ruta(8, "HHHH-88", "cerrada", [parada(1, 81, "Maipú", entrega("fallida", ESTA_MANANA, "Cliente ausente"))]);
    const deAyer = ruta(9, "IIII-99", "en_ruta", [parada(1, 91, "Maipú", entrega("fallida", AYER, "Cliente ausente"))]);
    const { camiones, resumen } = armarMonitoreo(datos({ abiertas: [deAyer], cerradas: [cerradaHoy] }));
    expect(resumen.entregasFallidas).toBe(1);
    // La cerrada no aparece en la lista: solo aporta su fallida.
    expect(camiones.map((c) => c.patente)).toEqual(["IIII-99"]);
  });

  it("toma la zona de la primera parada y la deja vacía si no reconoce la comuna", () => {
    const desconocida = ruta(10, "JJJJ-10", "en_ruta", [parada(1, 101, "Comuna Inventada"), parada(2, 102, "Maipú")]);
    expect(armarMonitoreo(datos({ abiertas: [desconocida] })).camiones[0]?.zona).toBeNull();
    expect(armarMonitoreo(datos({ abiertas: [desconocida], comunas: [] })).camiones[0]?.zona).toBeNull();
  });

  it("cuenta como sobre el punto de equilibrio desde 25 bultos", () => {
    const grande = new Map([[1, [orden(11, "cerrada", 25), orden(12, "en_ruta", 0), orden(13, "en_ruta", 0)]]]);
    expect(armarMonitoreo(datos({ abiertas: [enCurso], ordenesPorRuta: grande })).resumen.camionesSobreEquilibrio).toBe(1);
  });

  it("sin rutas ni órdenes, todo en cero y sin camiones", () => {
    expect(armarMonitoreo(datos({}))).toEqual({
      camiones: [],
      resumen: { camionesEnRuta: 0, camionesEnBodega: 0, bultosEntregados: 0, entregasFallidas: 0, camionesSobreEquilibrio: 0 },
    });
  });
});

describe("fechaLocal", () => {
  it("usa la fecha local, no la de UTC", () => {
    expect(fechaLocal(new Date(2026, 10, 7, 23, 50))).toBe("2026-11-07");
    expect(fechaLocal(new Date(2026, 0, 3, 0, 5).toISOString())).toBe("2026-01-03");
  });
});
