import type { AvisoProveedor, Proveedor } from "../types";

/** Proveedores simulados. Los correos y teléfonos son de ejemplo: reemplázalos por los reales. */
export const PROVEEDORES_INICIALES: Proveedor[] = [
  {
    id: "prov-01",
    nombre: "Transportes Andes Ltda.",
    contacto: "Marcela Pino",
    correo: "marcela.pino@example.com",
    telefono: "+56 9 5555 0101",
  },
  {
    id: "prov-02",
    nombre: "Fletes del Sur SpA",
    contacto: "Héctor Salinas",
    correo: "hector.salinas@example.com",
    telefono: "+56 9 5555 0202",
  },
  {
    id: "prov-03",
    nombre: "Logística Cordillera",
    contacto: "Paula Araya",
    correo: "paula.araya@example.com",
    telefono: "+56 9 5555 0303",
  },
];

export const AVISOS_INICIALES: AvisoProveedor[] = [
  {
    id: "avi-01",
    proveedorId: "prov-03",
    medio: "correo",
    fecha: "2026-10-12T10:30:00",
    documentos: 1,
  },
];
