import { View, Text, Pressable } from 'react-native';
import Icono from './componentes/Icono';
import { navegarA } from './navegacion';
import { crearEstilos, useTema } from './tema/tema';

// La dirección como una fila tocable: toda la fila es el área de toque (se usa con una mano dentro
// del camión), con un ícono de navegación al lado para que se vea que se puede tocar.
// Tocar abre la app de navegación recordada; mantener presionado vuelve a preguntar cuál usar.
export default function DireccionNavegable({
  direccion,
  comuna,
  grande = false,
}: {
  direccion: string;
  // null en ventas viejas: se omite, nunca se muestra «null».
  comuna: string | null;
  // grande: detalle de la parada. Si no, la versión compacta de la lista.
  grande?: boolean;
}) {
  const completa = comuna ? `${direccion}, ${comuna}` : direccion;
  const { c } = useTema();
  const s = useS();
  return (
    <Pressable
      onPress={() => navegarA(direccion, comuna)}
      onLongPress={() => navegarA(direccion, comuna, true)}
      accessibilityRole="button"
      accessibilityLabel={`Navegar a ${completa}`}
      accessibilityHint="Mantén presionado para elegir otra aplicación de navegación"
      style={({ pressed }) => [s.fila, grande && s.filaGrande, pressed && s.presionada]}
    >
      <View style={{ flex: 1 }}>
        {grande ? (
          <>
            <Text style={s.direccionGrande}>{direccion}</Text>
            {!!comuna && <Text style={s.comunaGrande}>{comuna}</Text>}
          </>
        ) : (
          <Text style={s.direccion}>{completa}</Text>
        )}
      </View>
      <View style={[s.icono, grande && s.iconoGrande]}>
        <Icono nombre="mapa" color={c.sobreOscuro} tamano={grande ? 22 : 16} />
      </View>
    </Pressable>
  );
}

const useS = crearEstilos((c) => ({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginTop: 4, borderRadius: 10 },
  filaGrande: { minHeight: 64, paddingVertical: 6 },
  presionada: { backgroundColor: c.exitoFondo },
  direccion: { fontSize: 13, color: c.tintaSuave },
  direccionGrande: { fontSize: 18, fontWeight: '700', color: c.tinta },
  comunaGrande: { fontSize: 14, color: c.tinta, marginTop: 2 },
  icono: { width: 32, height: 32, borderRadius: 16, backgroundColor: c.primario, alignItems: 'center', justifyContent: 'center' },
  iconoGrande: { width: 46, height: 46, borderRadius: 23 },
}));
