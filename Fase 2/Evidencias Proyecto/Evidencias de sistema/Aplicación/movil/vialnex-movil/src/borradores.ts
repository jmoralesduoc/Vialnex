import AsyncStorage from '@react-native-async-storage/async-storage';

// Lo que el conductor ya resolvió en una parada y todavía no se envió.
// En la calle la señal se cae y el teléfono cierra apps: hacerlo marcar todo de nuevo
// es la manera más rápida de que deje de usar la app. Sobrevive también a un 401 y al reingreso.
// Una evidencia ya subida se guarda solo por su url: si el sistema limpia los temporales, da igual,
// lo que importa ya está en el servidor. El archivo local se guarda solo mientras la subida falló,
// para poder reintentarla.
export type Evidencia = { url: string; uri?: undefined } | { uri: string; url?: undefined };

// 2: un bulto sin responder no está en `resultados`. En la forma anterior (sin versión) todos venían
// como entregados desde el inicio, así que ahí «entregado» no dice si el conductor lo tocó.
export const VERSION_BORRADOR = 2;

export type BorradorParada = {
  version: number;
  // Solo los bultos que el conductor respondió.
  resultados: Record<number, unknown>;
  motivoParadaId: number | null;
  observacion?: string;
  foto?: Evidencia;
  firma?: Evidencia;
};

const clave = (paradaId: number) => `borrador_parada_${paradaId}`;

// 'descartado': había un borrador de la forma anterior. Leerlo daría por respondidos bultos que nadie
// tocó, justo cuando el conductor cree que retomó lo suyo: se borra y la parada parte limpia.
export async function leerBorrador(paradaId: number): Promise<BorradorParada | 'descartado' | null> {
  try {
    const texto = await AsyncStorage.getItem(clave(paradaId));
    if (!texto) return null;
    const b = JSON.parse(texto) as Partial<BorradorParada>;
    if (b.version !== VERSION_BORRADOR) {
      await borrarBorrador(paradaId);
      return 'descartado';
    }
    return b as BorradorParada;
  } catch {
    return null;
  }
}

export async function guardarBorrador(paradaId: number, borrador: BorradorParada) {
  try {
    await AsyncStorage.setItem(clave(paradaId), JSON.stringify(borrador));
  } catch {
    // Sin almacenamiento la pantalla sigue funcionando; solo no sobrevive a un cierre de la app.
  }
}

// Una vez registrada la entrega: lo que queda en el teléfono ya no sirve.
export async function borrarBorrador(paradaId: number) {
  try {
    await AsyncStorage.removeItem(clave(paradaId));
  } catch {}
}
