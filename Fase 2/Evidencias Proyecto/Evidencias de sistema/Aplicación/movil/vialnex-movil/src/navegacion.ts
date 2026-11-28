// Abrir la dirección de una parada en Google Maps o Waze, para que el conductor no la escriba.
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { avisar } from './dialogo';

export type AppNavegacion = 'google' | 'waze';

export const NOMBRE_APP: Record<AppNavegacion, string> = { google: 'Google Maps', waze: 'Waze' };

// Enlaces https, no esquemas propios (waze://, comgooglemaps://): abren la app si está instalada y
// el navegador si no. Un esquema propio exige declararlo en app.json y, sin la app, muere sin aviso.
const ENLACE: Record<AppNavegacion, (destino: string) => string> = {
  google: (d) => `https://www.google.com/maps/dir/?api=1&destination=${d}`,
  waze: (d) => `https://waze.com/ul?q=${d}&navigate=yes`,
};

// Preferencia del teléfono, no de la sesión: un conductor con veinte paradas no elige veinte veces.
const CLAVE = 'app_navegacion';
let preferida: AppNavegacion | null | undefined; // undefined: todavía no se leyó

export async function leerPreferencia(): Promise<AppNavegacion | null> {
  if (preferida !== undefined) return preferida;
  try {
    const v = await AsyncStorage.getItem(CLAVE);
    preferida = v === 'google' || v === 'waze' ? v : null;
  } catch {
    preferida = null;
  }
  return preferida;
}

// null: volver a preguntar en el próximo toque.
export async function guardarPreferencia(app: AppNavegacion | null) {
  preferida = app;
  try {
    if (app) await AsyncStorage.setItem(CLAVE, app);
    else await AsyncStorage.removeItem(CLAVE);
  } catch {}
}

function preguntar(): Promise<AppNavegacion | null> {
  return new Promise((resolver) =>
    avisar(
      'Navegar con',
      'Se recuerda tu elección. Para cambiarla, mantén presionada la dirección o entra a «Mi cuenta».',
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolver(null) },
        { text: NOMBRE_APP.waze, onPress: () => resolver('waze') },
        { text: NOMBRE_APP.google, onPress: () => resolver('google') },
      ],
      { cancelable: true, onDismiss: () => resolver(null) }
    )
  );
}

// elegirDeNuevo: mantener presionado vuelve a mostrar las dos opciones.
// comuna null (ventas viejas): se busca solo con la calle y el país.
export async function navegarA(direccion: string, comuna: string | null, elegirDeNuevo = false) {
  let app = elegirDeNuevo ? null : await leerPreferencia();
  if (!app) {
    app = await preguntar();
    if (!app) return;
    await guardarPreferencia(app);
  }

  // Calle + comuna + país: solo con la calle, el buscador puede llevar a la misma dirección en
  // otra comuna, cosa que en Santiago pasa seguido.
  const destino = encodeURIComponent([direccion, comuna, 'Chile'].filter(Boolean).join(', '));
  try {
    await Linking.openURL(ENLACE[app](destino));
  } catch (e) {
    // Que no se abra la navegación no debe impedir nada más: un aviso breve y se sigue.
    avisar(
      'No se pudo abrir la navegación',
      `Abre ${NOMBRE_APP[app]} y busca: ${comuna ? `${direccion}, ${comuna}` : direccion}.`
    );
  }
}
