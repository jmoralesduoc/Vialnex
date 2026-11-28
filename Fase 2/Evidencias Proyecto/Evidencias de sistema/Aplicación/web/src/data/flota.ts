import type { FichaCamionInput } from "../types";

// Ids de data/proveedores.ts
const ANDES = "prov-01";
const SUR = "prov-02";
const CORDILLERA = "prov-03";

/**
 * Lo simulado de cada camión, por patente: el proveedor, que todavía no tiene
 * API. Los camiones mismos vienen de `GET /v2/vehiculos`; un camión de la API sin ficha aquí aparece
 * «sin datos» hasta que se complete en Gestión de flota (en memoria: se pierde al recargar).
 */
export const FICHAS_SIMULADAS: Record<string, FichaCamionInput> = {
  "BBCR-45": { proveedorId: ANDES },
  "DKRT-88": { proveedorId: ANDES },
  "GHLM-09": { proveedorId: SUR },
  "FVWX-77": { proveedorId: SUR },
  "HNQP-63": { proveedorId: CORDILLERA },
  "JLMN-31": { proveedorId: CORDILLERA },
};
