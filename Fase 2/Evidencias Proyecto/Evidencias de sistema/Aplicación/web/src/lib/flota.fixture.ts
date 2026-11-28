import type { Camion, DocumentoCamion, Indisponibilidad, Ruta } from "../types";

/** Datos de prueba con la forma que arman los servicios a partir de la API. Solo para los tests. */

/** Un catálogo de prueba: en la web real los tipos salen de `GET /v2/documentacion-vehicular/tipos`. */
const TIPOS_DE_PRUEBA = [
  { codigo: "revision_tecnica", nombre: "Revisión técnica" },
  { codigo: "permiso_circulacion", nombre: "Permiso de circulación" },
  { codigo: "seguro", nombre: "Seguro obligatorio" },
];

/** Un documento por tipo del catálogo de prueba, con la fecha de vencimiento indicada o sin documento. */
export function documentosDePrueba(vencimientos: Record<string, string>): DocumentoCamion[] {
  return TIPOS_DE_PRUEBA.map((t, i) => {
    const fecha = vencimientos[t.codigo] ?? null;
    return {
      tipo: t.codigo,
      nombre: t.nombre,
      diasAlerta: null,
      id: fecha ? i + 1 : null,
      vigenteDesde: null,
      fecha,
      archivoUrl: null,
    };
  });
}

const camion = (
  id: string,
  patente: string,
  proveedorId: string,
  vencimientos: Record<string, string>,
  extra: Partial<Camion> = {},
): Camion => ({
  id,
  patente,
  etiqueta: `${patente} · Volvo · FH`,
  estadoApi: "operativo",
  capacidadKg: 3500,
  capacidadM3: 18,
  proveedorId,
  estado: "en_bodega",
  documentos: documentosDePrueba(vencimientos),
  ...extra,
});

const ANDES = "prov-01";
const SUR = "prov-02";
const CORDILLERA = "prov-03";

export const CAMIONES_DE_PRUEBA: Camion[] = [
  camion("1", "BBCR-45", ANDES, { revision_tecnica: "2027-03-15", permiso_circulacion: "2027-03-31", seguro: "2027-03-31" }),
  camion("2", "DKRT-88", ANDES, { revision_tecnica: "2026-11-05", permiso_circulacion: "2027-03-31", seguro: "2027-03-31" }),
  camion("3", "GHLM-09", SUR, { revision_tecnica: "2027-01-20", permiso_circulacion: "2026-10-30", seguro: "2027-03-31" }),
  camion("4", "FVWX-77", SUR, { revision_tecnica: "2026-10-02", permiso_circulacion: "2027-03-31", seguro: "2027-03-31" }),
  camion("5", "HNQP-63", CORDILLERA, { revision_tecnica: "2027-05-30", permiso_circulacion: "2027-03-31", seguro: "2026-09-30" }),
  camion("6", "CFHK-12", CORDILLERA, { revision_tecnica: "2026-12-12", permiso_circulacion: "2027-03-31", seguro: "2027-03-31" }, { estado: "no_disponible" }),
  camion("7", "JLMN-31", CORDILLERA, { revision_tecnica: "2026-10-28", permiso_circulacion: "2027-03-31", seguro: "2027-03-31" }),
];

const ruta = (id: number, vehiculo: Camion, estado: Ruta["estado"], conductor: string | null, paradas = 4, resueltas = 0): Ruta => ({
  id,
  codigo: `RT-20261018-${id}`,
  estado,
  fecha: "2026-10-18",
  vehiculo: { id: Number(vehiculo.id), patente: vehiculo.patente },
  conductor: conductor ? { id: `c-${id}`, nombre: conductor } : null,
  paradas,
  resueltas,
});

const [bbcr, dkrt, ghlm, fvwx, hnqp, cfhk] = CAMIONES_DE_PRUEBA as [Camion, Camion, Camion, Camion, Camion, Camion];

export const RUTAS_DE_PRUEBA: Ruta[] = [
  ruta(1, bbcr, "en_ruta", "Luis Fuentes", 6, 4),
  ruta(2, dkrt, "en_ruta", "Carolina Meza", 5, 1),
  ruta(3, ghlm, "en_ruta", "Jorge Parra"),
  ruta(4, fvwx, "planificada", "Mauricio Díaz"),
  ruta(5, hnqp, "planificada", null),
  ruta(6, cfhk, "cerrada", "Rodrigo Silva", 3, 3),
];

export const INDISPONIBILIDADES_DE_PRUEBA: Indisponibilidad[] = [
  {
    id: "ind-01",
    camionId: "6",
    motivo: "falla_mecanica",
    detalle: "El proveedor informa falla de embrague.",
    desde: "2026-10-14",
    regresoEstimado: "2026-10-22",
    estado: "vigente",
    hasta: null,
  },
  {
    id: "ind-02",
    camionId: "1",
    motivo: "mantencion_proveedor",
    detalle: "Mantención programada por el proveedor.",
    desde: "2026-10-05",
    regresoEstimado: "2026-10-06",
    estado: "resuelta",
    hasta: "2026-10-06",
  },
];
