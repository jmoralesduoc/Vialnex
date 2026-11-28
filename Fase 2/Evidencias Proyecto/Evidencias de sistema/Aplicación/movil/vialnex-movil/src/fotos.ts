import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

// Una foto de teléfono moderno pasa de 8 MB (el máximo de /v2/archivos) en máxima calidad.
// 1600 px en el lado largo con compresión media alcanza para evidencia y sube mucho más rápido.
const LADO_MAXIMO = 1600;
const COMPRESION = 0.7;

export class SinPermiso extends Error {}

// Toma o elige una foto y la deja lista para subir como JPEG. null: la persona canceló.
export async function prepararFoto(camara: boolean): Promise<string | null> {
  const permiso = camara
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permiso.granted) {
    throw new SinPermiso(
      camara
        ? 'Autoriza el uso de la cámara para tomar la fotografía.'
        : 'Autoriza el acceso a las fotografías.'
    );
  }

  // Sin compresión acá: se comprime una sola vez, abajo, al redimensionar.
  const opciones: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 1 };
  const resultado = camara
    ? await ImagePicker.launchCameraAsync(opciones)
    : await ImagePicker.launchImageLibraryAsync(opciones);
  if (resultado.canceled || !resultado.assets.length) return null;

  const foto = resultado.assets[0];
  const acciones: ImageManipulator.Action[] = [];
  if (foto.width > LADO_MAXIMO || foto.height > LADO_MAXIMO) {
    acciones.push({ resize: foto.width >= foto.height ? { width: LADO_MAXIMO } : { height: LADO_MAXIMO } });
  }
  // Siempre JPEG, también si la galería entrega HEIC o PNG.
  const lista = await ImageManipulator.manipulateAsync(foto.uri, acciones, {
    compress: COMPRESION,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return lista.uri;
}
