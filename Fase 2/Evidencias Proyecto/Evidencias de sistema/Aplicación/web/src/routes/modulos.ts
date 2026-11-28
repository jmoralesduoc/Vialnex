export type AreaModulo = "acceso" | "comercial" | "operacion" | "flota" | "control";

export const ETIQUETA_AREA: Record<AreaModulo, string> = {
  acceso: "Acceso",
  comercial: "Comercial",
  operacion: "Operación",
  flota: "Flota y personal",
  control: "Control",
};

/**
 * Catálogo de módulos de la página. La web es dueña de estos nombres (`id`); la API solo guarda
 * cuáles tiene cada rol (`modulos` en /v2/roles) y entrega en el login la unión para cada persona.
 * Qué rol abre qué módulo se decide en la pantalla de roles, nunca aquí.
 */
export interface Modulo {
  id: string;
  nombre: string;
  path: string;
  area: AreaModulo;
  implementado: boolean;
}

export const MODULOS: Modulo[] = [
  { id: "usuarios", nombre: "Registro de usuarios", path: "/usuarios", area: "acceso", implementado: true },
  { id: "roles", nombre: "Roles", path: "/usuarios/roles", area: "acceso", implementado: true },
  { id: "ventas", nombre: "Interfaz de venta", path: "/ventas", area: "comercial", implementado: true },
  { id: "ordenes", nombre: "Orden de transporte", path: "/ordenes", area: "comercial", implementado: true },
  { id: "bodega", nombre: "Bodega y carga", path: "/bodega", area: "operacion", implementado: true },
  { id: "rutas", nombre: "Ruta y cambio de ruta", path: "/rutas", area: "operacion", implementado: true },
  { id: "monitoreo", nombre: "Monitoreo y cierre", path: "/monitoreo", area: "operacion", implementado: true },
  { id: "flota", nombre: "Gestión de flota", path: "/flota", area: "flota", implementado: true },
  // El id y la ruta siguen siendo «mantenimiento» porque los roles ya guardan ese nombre; solo cambia lo que se ve.
  { id: "mantenimiento", nombre: "Disponibilidad y documentos", path: "/mantenimiento", area: "flota", implementado: true },
  { id: "personal", nombre: "Personal", path: "/personal", area: "flota", implementado: true },
  { id: "zoom-camiones", nombre: "Zoom de camiones", path: "/zoom-camiones", area: "flota", implementado: true },
  // El id «dashboard» ya está guardado en los roles; solo cambia el nombre que se ve.
  { id: "dashboard", nombre: "Dashboard general", path: "/dashboard", area: "control", implementado: true },
  // Lo mismo sin facturación: para quien supervisa la operación y no tiene por qué ver los ingresos.
  { id: "dashboard-operativo", nombre: "Dashboard operativo", path: "/dashboard/operativo", area: "control", implementado: true },
];

/** Los nombres que la web no conoce se ignoran: son permisos inofensivos que no abren nada. */
export function modulosDisponibles(ids: string[]): Modulo[] {
  return MODULOS.filter((modulo) => ids.includes(modulo.id));
}

/** Nombre legible de un módulo; si la web ya no lo usa, el nombre tal cual viene. */
export function nombreModulo(id: string): string {
  return MODULOS.find((modulo) => modulo.id === id)?.nombre ?? id;
}

export function esModuloConocido(id: string): boolean {
  return MODULOS.some((modulo) => modulo.id === id);
}

/** Orden en que el menú lateral muestra las áreas. */
export const ORDEN_AREAS: AreaModulo[] = ["comercial", "operacion", "flota", "control", "acceso"];

/**
 * Primero los módulos de la web, en el orden del menú lateral (por área y, dentro de cada área, como está en el
 * catálogo); después los que la web no conoce, por nombre.
 */
export function ordenarIdsModulos(ids: string[]): string[] {
  const unicos = [...new Set(ids)];
  const conocidos = MODULOS.filter((m) => unicos.includes(m.id))
    .map((m, indice) => ({ id: m.id, area: ORDEN_AREAS.indexOf(m.area), indice }))
    .sort((a, b) => a.area - b.area || a.indice - b.indice)
    .map((m) => m.id);
  const desconocidos = unicos.filter((id) => !esModuloConocido(id)).sort((a, b) => a.localeCompare(b, "es"));
  return [...conocidos, ...desconocidos];
}
