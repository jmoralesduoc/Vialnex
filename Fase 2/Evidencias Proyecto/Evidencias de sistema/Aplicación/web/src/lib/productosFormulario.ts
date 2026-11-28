import type { ProductoImportado } from "./importarVenta";
import { generarId } from "./utils";

/** Una fila del formulario: los números van como texto para poder dejar el campo vacío mientras se escribe. */
export interface FilaProducto {
  id: string;
  descripcion: string;
  cantidad: string;
  largoCm: string;
  anchoCm: string;
  altoCm: string;
  pesoKg: string;
}

export const CAMPOS_NUMERICOS = [
  ["cantidad", "Cant."],
  ["largoCm", "Largo (cm)"],
  ["anchoCm", "Ancho (cm)"],
  ["altoCm", "Alto (cm)"],
  ["pesoKg", "Peso (kg)"],
] as const;

export function filaProductoVacia(): FilaProducto {
  return { id: generarId("prod"), descripcion: "", cantidad: "1", largoCm: "", anchoCm: "", altoCm: "", pesoKg: "" };
}

export function filaDesdeProducto(p: ProductoImportado): FilaProducto {
  return {
    id: generarId("prod"),
    descripcion: p.descripcion,
    cantidad: String(p.cantidad),
    largoCm: String(p.largoCm),
    anchoCm: String(p.anchoCm),
    altoCm: String(p.altoCm),
    pesoKg: String(p.pesoKg),
  };
}

/** null si a la fila le falta la descripción o algún número: el formulario solo exige que todo esté completo. */
export function productoDesdeFila(f: FilaProducto): ProductoImportado | null {
  const numeros = CAMPOS_NUMERICOS.map(([campo]) => (f[campo].trim() === "" ? NaN : Number(f[campo].replace(",", "."))));
  if (!f.descripcion.trim() || numeros.some((n) => !Number.isFinite(n))) return null;
  const [cantidad, largoCm, anchoCm, altoCm, pesoKg] = numeros as [number, number, number, number, number];
  return { descripcion: f.descripcion.trim(), cantidad, largoCm, anchoCm, altoCm, pesoKg };
}
