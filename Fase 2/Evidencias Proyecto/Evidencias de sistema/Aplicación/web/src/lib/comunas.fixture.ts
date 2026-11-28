import type { ComunaApi } from "../api/comunas";
import { comunaDesdeApi } from "./comunas";

const rm = (id: number, nombre: string, zona = "RM urbana"): ComunaApi => ({
  id,
  nombre,
  region: "Región Metropolitana",
  clave: nombre.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""),
  zona: { id: zona === "RM urbana" ? 1 : 2, nombre: zona },
});

/** Respuesta de /v2/comunas con la forma de la API; solo para los tests. */
export const RESPUESTA_COMUNAS_DE_PRUEBA: ComunaApi[] = [
  rm(1, "Santiago"), rm(2, "Providencia"), rm(3, "Las Condes"), rm(4, "Ñuñoa"), rm(5, "La Florida"),
  rm(6, "Maipú"), rm(7, "Quilicura"), rm(8, "Pudahuel"), rm(9, "Puente Alto", "RM periférica"),
  rm(12, "San Miguel"), rm(13, "Estación Central"), rm(14, "La Reina"), rm(15, "Cerrillos"),
  rm(16, "Peñalolén"), rm(17, "Independencia"), rm(18, "Isla Nueva", "Zona Nueva"),
];

export const COMUNAS_DE_PRUEBA = RESPUESTA_COMUNAS_DE_PRUEBA.map(comunaDesdeApi);
