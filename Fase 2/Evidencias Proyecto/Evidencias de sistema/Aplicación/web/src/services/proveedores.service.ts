import { AVISOS_INICIALES, PROVEEDORES_INICIALES } from "../data/proveedores";
import { errorProveedor } from "../lib/avisos";
import { esperar, generarId } from "../lib/utils";
import type { AvisoProveedor, MedioAviso, Proveedor, ProveedorInput } from "../types";

let proveedores: Proveedor[] = structuredClone(PROVEEDORES_INICIALES);
let avisos: AvisoProveedor[] = structuredClone(AVISOS_INICIALES);

export async function listarProveedores(): Promise<Proveedor[]> {
  await esperar(200);
  return structuredClone(proveedores);
}

/** Lectura directa para que otros servicios (flota) validen contra los proveedores sin esperar. */
export function buscarProveedorPorId(id: string): Proveedor | undefined {
  return proveedores.find((p) => p.id === id);
}

function limpiar(input: ProveedorInput, idActual: string | null): ProveedorInput {
  const error = errorProveedor(input);
  if (error) throw new Error(error);
  const nombre = input.nombre.trim();
  if (proveedores.some((p) => p.id !== idActual && p.nombre.toLowerCase() === nombre.toLowerCase())) {
    throw new Error(`Ya existe un proveedor llamado "${nombre}".`);
  }
  return {
    nombre,
    contacto: input.contacto.trim(),
    correo: input.correo.trim(),
    telefono: input.telefono.trim(),
  };
}

export async function crearProveedor(input: ProveedorInput): Promise<Proveedor> {
  await esperar(250);
  const proveedor: Proveedor = { id: generarId("prov"), ...limpiar(input, null) };
  proveedores = [...proveedores, proveedor];
  return structuredClone(proveedor);
}

export async function actualizarProveedor(id: string, input: ProveedorInput): Promise<Proveedor> {
  await esperar(250);
  if (!buscarProveedorPorId(id)) throw new Error("Proveedor no encontrado.");
  const actualizado: Proveedor = { id, ...limpiar(input, id) };
  proveedores = proveedores.map((p) => (p.id === id ? actualizado : p));
  return structuredClone(actualizado);
}

export async function listarAvisos(): Promise<AvisoProveedor[]> {
  await esperar(150);
  return structuredClone(avisos);
}

/** Deja constancia de que se abrió el aviso; la web no puede saber si el mensaje llegó a enviarse. */
export async function registrarAviso(proveedorId: string, medio: MedioAviso, documentos: number): Promise<void> {
  await esperar(100);
  if (!buscarProveedorPorId(proveedorId)) throw new Error("Proveedor no encontrado.");
  avisos = [
    ...avisos,
    { id: generarId("avi"), proveedorId, medio, fecha: new Date().toISOString(), documentos },
  ];
}
