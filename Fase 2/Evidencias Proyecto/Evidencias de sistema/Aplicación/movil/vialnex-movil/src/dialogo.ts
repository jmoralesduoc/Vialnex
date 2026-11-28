// Reemplazo de Alert.alert con la misma firma. En react-native-web, Alert.alert no hace nada:
// no muestra el diálogo ni llama a ningún onPress, así que un botón que pide confirmación queda muerto.
// En el teléfono se usa el diálogo nativo; en la web, los del navegador.
import { Alert, AlertButton, AlertOptions, Platform } from 'react-native';

export function avisar(titulo: string, mensaje?: string, botones?: AlertButton[], opciones?: AlertOptions) {
  if (Platform.OS !== 'web') {
    Alert.alert(titulo, mensaje, botones, opciones);
    return;
  }

  const texto = mensaje ? `${titulo}\n\n${mensaje}` : titulo;
  const cancelar = botones?.find((b) => b.style === 'cancel');
  // Por convención el botón principal va al final: se ofrece primero.
  const acciones = (botones ?? []).filter((b) => b !== cancelar).reverse();

  // Solo informativo: un aviso y, si hay, su único botón.
  if (!cancelar && acciones.length <= 1) {
    window.alert(texto);
    acciones[0]?.onPress?.();
    return;
  }

  // Con cancelar: una pregunta por acción. «Aceptar» elige esa acción; cancelar todas, la de cancelar.
  for (const b of acciones) {
    const pregunta = acciones.length === 1 ? texto : `${texto}\n\nAceptar: «${b.text}»`;
    if (window.confirm(pregunta)) {
      b.onPress?.();
      return;
    }
  }
  cancelar?.onPress?.();
}
