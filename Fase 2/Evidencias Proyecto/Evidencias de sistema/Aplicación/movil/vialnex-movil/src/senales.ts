// Señales del escaneo. La vibración es el canal principal: la bodega es ruidosa, el teléfono
// va en una funda al cinto y el bodeguero puede usar protección auditiva. El sonido refuerza
// y se puede silenciar; la vibración no.
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import { AudioPlayer, createAudioPlayer } from 'expo-audio';

export type Senal = 'exito' | 'repetido' | 'error';

const VIBRACION: Record<Senal, Haptics.NotificationFeedbackType> = {
  exito: Haptics.NotificationFeedbackType.Success,
  repetido: Haptics.NotificationFeedbackType.Warning,
  error: Haptics.NotificationFeedbackType.Error,
};

const SONIDO: Record<Senal, number> = {
  exito: require('../assets/sonidos/exito.wav'),
  repetido: require('../assets/sonidos/repetido.wav'),
  error: require('../assets/sonidos/error.wav'),
};

// Un reproductor por sonido, creado la primera vez y reutilizado: escanear se repite cien veces al día.
const reproductores: Partial<Record<Senal, AudioPlayer>> = {};

// Preferencia del teléfono, no de la sesión: sobrevive al cerrar sesión.
// SecureStore porque es el único almacenamiento del proyecto; el valor no es secreto.
const CLAVE_SILENCIO = 'sonido_silenciado';
let silenciado = false;

export async function cargarSilencio(): Promise<boolean> {
  try {
    silenciado = (await SecureStore.getItemAsync(CLAVE_SILENCIO)) === '1';
  } catch {}
  return silenciado;
}

export async function guardarSilencio(valor: boolean) {
  silenciado = valor;
  try {
    await SecureStore.setItemAsync(CLAVE_SILENCIO, valor ? '1' : '0');
  } catch {}
}

export function senal(tipo: Senal) {
  if (Platform.OS !== 'web') Haptics.notificationAsync(VIBRACION[tipo]).catch(() => {});
  if (silenciado) return;
  try {
    const p = (reproductores[tipo] ??= createAudioPlayer(SONIDO[tipo]));
    // Volver al inicio antes de sonar: el reproductor queda al final tras la vez anterior.
    p.seekTo(0).then(
      () => p.play(),
      () => p.play()
    );
  } catch {
    // Sin sonido queda la vibración, que es lo que importa.
  }
}
