/**
 * El respaldo de un documento del camión: PDF o imagen. Aquí solo se avisa de lo evidente antes de subirlo; quien
 * manda es `POST /v2/archivos` (PDF, JPEG, PNG, WebP o HEIC, hasta 8 MB, y revisa el contenido).
 */
export const TIPOS_ARCHIVO_DOCUMENTO = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"];

/** Lo que se pone en `accept` del selector de archivos. */
export const ACCEPT_ARCHIVO_DOCUMENTO = ".pdf,.jpg,.jpeg,.png,.webp,.heic,application/pdf,image/jpeg,image/png,image/webp,image/heic";

export const MAX_BYTES_ARCHIVO_DOCUMENTO = 8 * 1024 * 1024;

/** `null` si el archivo sirve; si no, el motivo en palabras para quien lo sube. */
export function errorArchivoDocumento(archivo: { type: string; size: number }): string | null {
  if (!TIPOS_ARCHIVO_DOCUMENTO.includes(archivo.type)) return "El documento debe ser un PDF o una imagen (JPG, PNG, WebP o HEIC).";
  if (archivo.size > MAX_BYTES_ARCHIVO_DOCUMENTO) return "El documento pasa de 8 MB. Elige uno más liviano.";
  if (archivo.size === 0) return "El archivo está vacío.";
  return null;
}
