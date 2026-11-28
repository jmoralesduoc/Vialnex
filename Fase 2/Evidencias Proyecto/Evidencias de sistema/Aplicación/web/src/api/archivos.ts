import { peticion } from "./cliente";

export interface ArchivoSubido {
  /** Relativa al servidor; es la que se manda como `evidencia_url` o `archivo_url`. Para mostrarla, pasarla por `urlDelServidor`. */
  url: string;
  nombre: string;
  bytes: number;
}

/** `POST /v2/archivos`: una imagen JPEG, PNG, WebP o HEIC, o un PDF, de hasta 8 MB (422 si el tipo no sirve, 413 si pesa más). */
export function subirArchivoApi(archivo: File): Promise<ArchivoSubido> {
  const formulario = new FormData();
  formulario.append("archivo", archivo);
  return peticion<ArchivoSubido>("POST", "/v2/archivos", { cuerpo: formulario });
}
