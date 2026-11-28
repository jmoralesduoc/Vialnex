export type Zona = "rm_urbana" | "rm_periferica" | "region";

export const ETIQUETA_ZONA: Record<Zona, string> = {
  rm_urbana: "RM urbana",
  rm_periferica: "RM periférica",
  region: "Región",
};

/** Una comuna del catálogo de la API (la base de datos es la única fuente). */
export interface ComunaZona {
  comuna: string;
  /** Nombre normalizado que entrega la API; es con lo que se compara lo que escribe la persona. */
  clave: string;
  /** Zona como la nombra la API, p. ej. "RM urbana". */
  zonaNombre: string;
}
