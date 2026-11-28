const URL_BASE = import.meta.env.VITE_API_URL as string | undefined;
const API_KEY = import.meta.env.VITE_API_KEY as string | undefined;

if (!URL_BASE || !API_KEY) {
  throw new Error("Falta configurar VITE_API_URL y VITE_API_KEY en el archivo .env.local.");
}

const CLAVE_TOKEN = "vialnex.token";
export const EVENTO_SESION_VENCIDA = "vialnex:sesion-vencida";

/** Las URL de archivos que devuelve la API son relativas al servidor («/api/v2/archivos/…»). */
export function urlDelServidor(ruta: string): string {
  if (/^https?:\/\//.test(ruta)) return ruta;
  return new URL(ruta, URL_BASE).toString();
}

export function leerToken(): string | null {
  try {
    return localStorage.getItem(CLAVE_TOKEN);
  } catch {
    return null;
  }
}

export function guardarToken(token: string): void {
  try {
    localStorage.setItem(CLAVE_TOKEN, token);
  } catch {
    // Sin almacenamiento la sesión dura hasta recargar la página.
  }
}

export function borrarToken(): void {
  try {
    localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    // Nada que borrar.
  }
}

export class ErrorApi extends Error {
  readonly estado: number;
  readonly mensajes: string[];
  /** Código de negocio que manda la API (p. ej. `COMUNA_NO_EXISTE`); null si no vino. */
  readonly codigo: string | null;
  /** Cuerpo completo de la respuesta, por si trae datos para armar un mensaje útil. */
  readonly cuerpo: unknown;

  constructor(estado: number, mensajes: string[], codigo: string | null = null, cuerpo: unknown = null) {
    super(mensajes[0] ?? "Error de comunicación con el servidor.");
    this.estado = estado;
    this.mensajes = mensajes;
    this.codigo = codigo;
    this.cuerpo = cuerpo;
  }

  get sinPermiso(): boolean {
    return this.estado === 403;
  }
}

/** La API responde `message` como texto o como arreglo; aquí siempre es arreglo. */
function normalizarMensajes(cuerpo: unknown, estado: number): string[] {
  const mensaje = (cuerpo as { message?: unknown } | null)?.message;
  if (Array.isArray(mensaje)) return mensaje.map(String);
  if (typeof mensaje === "string") return [mensaje];
  return [`Error ${estado} del servidor.`];
}

export async function peticion<T>(
  metodo: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  ruta: string,
  opciones: {
    cuerpo?: unknown;
    consulta?: Record<string, string | number | boolean | undefined>;
    /** Un 401 es un error del formulario (p. ej. contraseña actual incorrecta), no una sesión vencida. */
    sinCierreDeSesion?: boolean;
  } = {},
): Promise<T> {
  const parametros = new URLSearchParams();
  for (const [clave, valor] of Object.entries(opciones.consulta ?? {})) {
    if (valor !== undefined && valor !== "") parametros.set(clave, String(valor));
  }
  const query = parametros.size > 0 ? `?${parametros}` : "";

  const token = leerToken();
  const cabeceras: Record<string, string> = { "X-API-Key": API_KEY! };
  // Un FormData (subida de archivos) lleva su propio Content-Type con el separador; no se le pone uno.
  const esFormulario = opciones.cuerpo instanceof FormData;
  if (opciones.cuerpo !== undefined && !esFormulario) cabeceras["Content-Type"] = "application/json";
  if (token) cabeceras.Authorization = `Bearer ${token}`;

  let respuesta: Response;
  try {
    respuesta = await fetch(`${URL_BASE}${ruta}${query}`, {
      method: metodo,
      headers: cabeceras,
      body:
        opciones.cuerpo === undefined
          ? undefined
          : esFormulario
            ? (opciones.cuerpo as FormData)
            : JSON.stringify(opciones.cuerpo),
    });
  } catch {
    throw new ErrorApi(0, ["No hubo respuesta del servidor. Revisa tu conexión."]);
  }

  const texto = await respuesta.text();
  let cuerpo: unknown = null;
  try {
    cuerpo = texto ? JSON.parse(texto) : null;
  } catch {
    cuerpo = null;
  }

  if (!respuesta.ok) {
    // Solo es "sesión vencida" si se envió token; un login fallido también devuelve 401.
    const mensajes = normalizarMensajes(cuerpo, respuesta.status);
    if (respuesta.status === 401 && token && !opciones.sinCierreDeSesion) {
      borrarToken();
      // El motivo (contraseña cambiada, cuenta desactivada, token vencido) viaja al login.
      window.dispatchEvent(new CustomEvent<string>(EVENTO_SESION_VENCIDA, { detail: mensajes[0] }));
    }
    const codigo = (cuerpo as { codigo?: unknown } | null)?.codigo;
    throw new ErrorApi(respuesta.status, mensajes, typeof codigo === "string" ? codigo : null, cuerpo);
  }

  return cuerpo as T;
}
