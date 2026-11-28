import { api } from './api';

// POST /v2/archivos: máximo 8 MB, solo image/jpeg, image/png, image/webp o image/heic.
// Devuelve la url que va tal cual en evidencia_url, foto_url o firma_url. Nunca se arma a mano.
export type TipoImagen = 'image/jpeg' | 'image/png';

export async function subirArchivo(uri: string, tipo: TipoImagen): Promise<string> {
  const cuerpo = new FormData();
  // El nombre lo descarta el servidor; la extensión ayuda a quien lea los registros.
  const nombre = tipo === 'image/png' ? 'archivo.png' : 'archivo.jpg';
  cuerpo.append('archivo', { uri, name: nombre, type: tipo } as any);
  // No fijar Content-Type: Axios debe generar el multipart y su boundary.
  const { data } = await api.post<{ url: string }>('/v2/archivos', cuerpo, {
    headers: { 'Content-Type': undefined },
    timeout: 60000,
  });
  return data.url;
}
