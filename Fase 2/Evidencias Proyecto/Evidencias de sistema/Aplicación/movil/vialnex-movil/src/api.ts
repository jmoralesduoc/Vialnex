// Cliente HTTP único de la app. Ninguna pantalla llama a fetch ni a axios directo.
import axios, { AxiosError } from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { avisar } from './dialogo';
import type { Usuario } from './usuarios';

declare module 'axios' {
  interface AxiosRequestConfig {
    // No enviar el token aunque haya sesión (login, pedir y confirmar código).
    sinSesion?: boolean;
  }
}

// La clave de la app identifica a la aplicación, no autentica a nadie: no es un secreto.
// Única fuente: app.json → extra. Se incrusta al compilar: si cambia, hay que reconstruir.
const { apiUrl, apiKey } = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; apiKey?: string };

// Sin esto, una clave vacía o de relleno solo se nota como «Clave de API no válida» en el login.
if (!apiUrl || !apiKey?.startsWith('vnx_mov_')) {
  // Dice qué falta sin mostrar el valor de la clave: los registros no llevan claves ni tokens.
  console.error(
    'Configuración de la API incompleta en app.json → extra: ' +
      `apiUrl ${apiUrl ? 'presente' : 'falta'}, apiKey ${apiKey ? 'con formato inesperado' : 'falta'}`
  );
}

// Para mostrar un archivo subido. La url de /v2/archivos ya incluye /api (es una ruta desde la raíz
// del servidor): se pega al host, no a apiUrl, o sale /api/api/... y da 404.
export function urlArchivo(url: string) {
  return (apiUrl ?? '').replace(/\/api$/, '') + url;
}

export class ErrorApi extends Error {
  // codigo: para ramificar en el programa. message: para la persona, nunca para comparar.
  // cuerpo: la respuesta completa, para los errores que traen datos (POSICION_YA_CARGADA trae avance).
  // sinRespuesta: no llegó respuesta. 'tiempo' = se acabó la espera y NO se sabe si el servidor lo
  // registró; 'conexion' = no se pudo llegar al servidor, así que no se registró.
  constructor(
    message: string,
    public status?: number,
    public codigo?: CodigoError,
    public cuerpo?: unknown,
    public sinRespuesta?: 'tiempo' | 'conexion'
  ) {
    super(message);
  }
}

export const TEXTO_TIEMPO_AGOTADO =
  'Se acabó el tiempo de espera. Puede que sí haya quedado registrado: revisa antes de repetir.';
const TEXTO_SIN_CONEXION = 'No se pudo conectar con el servidor. Revisa tu conexión.';
const TEXTO_GENERICO = 'No se pudo completar la operación. Vuelve a intentar.';

// El texto que se le muestra a la persona por cualquier error. El de la API si lo trae; si no
// (un error de programación, una librería), un texto fijo, y el detalle técnico a la consola.
// Se registra nombre y mensaje, nunca el objeto entero: podría llevar cabeceras con el token.
export function mensajeDeError(e: unknown): string {
  if (e instanceof ErrorApi) return e.message;
  console.error('Error inesperado:', e instanceof Error ? `${e.name}: ${e.message}\n${e.stack ?? ''}` : String(e));
  return TEXTO_GENERICO;
}

// Los códigos de error que la API documenta (PROMPT_APP_MOVIL.md, secciones 2.1, 2.2 y 7,
// más los de bodega). Las respuestas correctas y los 400 de validación no traen codigo.
export type CodigoError =
  // Bodega: escanear, incidencia y confirmar
  | 'POSICION_YA_CARGADA'
  | 'ORDEN_CERRADA'
  | 'CODIGO_OTRA_ORDEN'
  | 'CODIGO_DESCONOCIDO'
  | 'ORDEN_NO_EXISTE'
  | 'POSICION_YA_MARCADA'
  | 'POSICION_DE_OTRA_ORDEN'
  | 'FALTA_EVIDENCIA'
  | 'POSICIONES_PENDIENTES'
  | 'SIN_POSICIONES'
  | 'NINGUNA_CARGADA'
  // Bodega: corregir una marca (POST .../revertir). SIN_PERMISO lo comparte con transporte.
  | 'FALTA_NOTA'
  | 'POSICION_NO_MARCADA'
  // Bodega: camión y asignación (sección 4.0)
  | 'FALTA_VEHICULO'
  | 'VEHICULO_NO_EXISTE'
  | 'VEHICULO_NO_OPERATIVO'
  | 'ORDEN_SIN_VEHICULO'
  | 'SUPERA_PESO'
  | 'SUPERA_VOLUMEN'
  | 'NO_CABE_EN_VEHICULO'
  | 'ORDEN_SIN_ASIGNAR'
  | 'ORDEN_DE_OTRO'
  // Transporte (PROMPT_APP_MOVIL_CONDUCTOR.md, sección 9). FALTA_EVIDENCIA lo comparte con bodega.
  | 'SIN_RUTA'
  | 'SIN_PERSONAL'
  | 'PERSONAL_YA_EXISTE'
  | 'SIN_PERMISO'
  | 'RUTA_NO_INICIADA'
  | 'RUTA_TERMINADA'
  | 'NO_ES_SU_RUTA'
  | 'PARADA_YA_ENTREGADA'
  | 'PARADAS_PENDIENTES'
  | 'BULTOS_SIN_RESPUESTA'
  | 'MOTIVO_INVALIDO'
  // Recorrido (PROMPT_APP_CONDUCTOR_RECORRIDO.md)
  | 'FRANJA_INVALIDA'
  | 'PARADA_RESUELTA'
  // Acceso y sesión
  | 'CLAVE_INCORRECTA'
  | 'CLAVE_NO_CREADA'
  | 'CUENTA_DESACTIVADA'
  | 'SOLO_WEB'
  | 'SIN_ROL_MOVIL'
  | 'ROL_MOVIL_MULTIPLE'
  | 'USUARIO_NO_EXISTE'
  | 'CODIGO_INVALIDO'
  | 'CLAVE_INVALIDA'
  | 'CLAVE_CAMBIADA'
  | 'SESION_INVALIDA'
  | 'TOKEN_INVALIDO'
  | 'SIN_TOKEN';

// Sesión persistente: token y usuario se guardan y se borran juntos, solo acá. Nunca la contraseña.
const CLAVE_TOKEN = 'token';
const CLAVE_USUARIO = 'usuario';
let token: string | null = null;

// recordar false: la sesión vive solo en memoria y se pierde al cerrar la app. Se borra lo que hubiera
// guardado de antes, para que el próximo arranque no restaure otra sesión.
export async function guardarSesion(nuevoToken: string, usuario: Usuario, recordar = true) {
  token = nuevoToken;
  if (!recordar) {
    await borrarAlmacenada();
    return;
  }
  try {
    await SecureStore.setItemAsync(CLAVE_TOKEN, nuevoToken);
    await SecureStore.setItemAsync(CLAVE_USUARIO, JSON.stringify(usuario));
  } catch {
    // SecureStore no está disponible en web; la sesión sigue en memoria.
  }
}

// Marca en otro almacenamiento que la sesión guardada no vale: si SecureStore no pudo borrarla,
// el próximo arranque no la restaura (en un teléfono compartido, entraría la cuenta anterior).
const CLAVE_SESION_INVALIDA = 'sesion_invalida';

// Devuelve el usuario solo si están el token y el usuario; si falta uno, borra los dos.
export async function cargarSesion(): Promise<Usuario | null> {
  let invalida = false;
  try {
    invalida = (await AsyncStorage.getItem(CLAVE_SESION_INVALIDA)) === '1';
  } catch {
    // Sin poder leer la marca no se arriesga: la sesión no se restaura.
    invalida = true;
  }
  if (invalida) {
    // Se intenta borrar otra vez; la marca se quita solo si ahora sí se pudo.
    if (await borrarAlmacenada()) {
      try {
        await AsyncStorage.removeItem(CLAVE_SESION_INVALIDA);
      } catch {}
    }
    token = null;
    return null;
  }

  let usuario: Usuario | null = null;
  try {
    token = await SecureStore.getItemAsync(CLAVE_TOKEN);
    const guardado = await SecureStore.getItemAsync(CLAVE_USUARIO);
    if (guardado) usuario = JSON.parse(guardado);
  } catch {}
  if (token && usuario) return usuario;
  await borrarSesion();
  return null;
}

// true si quedó borrada.
async function borrarAlmacenada(): Promise<boolean> {
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(CLAVE_TOKEN),
      SecureStore.deleteItemAsync(CLAVE_USUARIO),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function borrarSesion() {
  token = null;
  if (await borrarAlmacenada()) return;
  // No se pudo borrar: se marca como inválida para que el próximo arranque no la restaure, y se avisa.
  try {
    await AsyncStorage.setItem(CLAVE_SESION_INVALIDA, '1');
  } catch {}
  avisar(
    'No se pudo borrar la sesión del teléfono',
    'Saliste de la cuenta, pero el teléfono no permitió borrar los datos de la sesión. ' +
      'La aplicación no la va a restaurar al abrirse. Si el problema se repite, avisa a administración.'
  );
}

// Quien muestra la navegación (App) se suscribe para volver al login cuando la sesión muere.
type AlExpirar = (mensaje: string) => void;
const suscriptores = new Set<AlExpirar>();

export function alExpirarSesion(fn: AlExpirar) {
  suscriptores.add(fn);
  return () => {
    suscriptores.delete(fn);
  };
}

export const api = axios.create({
  baseURL: apiUrl,
  timeout: 15000,
  headers: { 'X-API-Key': apiKey ?? '' },
});

api.interceptors.request.use((config) => {
  if (token && !config.sinSesion) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (e: AxiosError<{ message?: string | string[]; codigo?: CodigoError }>) => {
    if (!e.response) {
      // Timeout: la petición pudo llegar y registrarse aunque la respuesta no volviera.
      // No es lo mismo que no haber podido conectar: decirlo evita que se repita algo que ya entró.
      if (e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT') {
        throw new ErrorApi(TEXTO_TIEMPO_AGOTADO, undefined, undefined, undefined, 'tiempo');
      }
      throw new ErrorApi(TEXTO_SIN_CONEXION, undefined, undefined, undefined, 'conexion');
    }
    const { status, data } = e.response;
    // message es arreglo solo en los errores de validación (400).
    const deLaApi = Array.isArray(data?.message) ? data.message.join('\n') : data?.message;
    // Sin texto de la API (un 500 sin cuerpo, un proxy): un mensaje fijo, y el estado a la consola.
    if (!deLaApi) console.error(`Respuesta ${status} sin mensaje de la API`);
    const texto = deLaApi || TEXTO_GENERICO;

    // Con token, un 401 siempre es sesión muerta, en cualquier ruta.
    // Sin token (p. ej. contraseña mala en el login) no hay sesión que expirar.
    // Se distingue por el token, no por el codigo: así lo pide el contrato.
    const llevabaToken = !!e.config?.headers?.Authorization;
    if (status === 401 && llevabaToken) {
      await borrarSesion();
      suscriptores.forEach((fn) => fn(texto));
    }
    throw new ErrorApi(texto, status, data?.codigo, data);
  }
);
