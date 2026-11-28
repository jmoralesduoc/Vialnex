import { useState } from 'react';
import { View, Text, Pressable, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { iniciales } from '../formato';
import { crearEstilos, useTema } from '../tema/tema';
import Icono from './Icono';

export type OpcionMenu = { texto: string; onPress: () => void; peligro?: boolean };

// Ficha con las iniciales en el encabezado. Al tocarla abre un menú con las opciones de la cuenta.
export default function MenuUsuario({ nombre, opciones }: { nombre: string; opciones: OpcionMenu[] }) {
  const { c } = useTema();
  const s = useS();
  const insets = useSafeAreaInsets();
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setAbierto(true)}
        style={({ pressed }) => [s.ficha, pressed && { backgroundColor: c.encabezadoBorde }]}
        accessibilityRole="button"
        accessibilityLabel={`Menú de ${nombre}`}
      >
        <View style={s.iniciales}>
          <Text style={s.inicialesTexto}>{iniciales(nombre)}</Text>
        </View>
        <Icono nombre="abajo" color={c.sobreOscuro} tamano={16} />
      </Pressable>

      <Modal visible={abierto} transparent animationType="fade" onRequestClose={() => setAbierto(false)}>
        <Pressable style={s.velo} onPress={() => setAbierto(false)} accessibilityLabel="Cerrar menú">
          <View style={[s.panel, { marginTop: insets.top + 56 }]}>
            <Text style={s.nombre} numberOfLines={1}>{nombre}</Text>
            {opciones.map((o) => (
              <Pressable
                key={o.texto}
                onPress={() => {
                  setAbierto(false);
                  o.onPress();
                }}
                style={({ pressed }) => [s.opcion, pressed && { backgroundColor: c.fondo }]}
                accessibilityRole="menuitem"
              >
                <Text style={[s.opcionTexto, o.peligro && { color: c.errorTexto }]}>{o.texto}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const useS = crearEstilos((c) => ({
  ficha: {
    flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingLeft: 4, paddingRight: 8,
    borderRadius: 999, borderWidth: 1, borderColor: c.encabezadoBorde, backgroundColor: c.encabezadoTarjeta,
  },
  iniciales: { width: 34, height: 34, borderRadius: 17, backgroundColor: c.primario, alignItems: 'center', justifyContent: 'center' },
  inicialesTexto: { color: c.sobreOscuro, fontSize: 13, fontWeight: '700' },
  velo: { flex: 1, backgroundColor: c.velo, alignItems: 'flex-end', paddingHorizontal: 16 },
  panel: {
    minWidth: 220, backgroundColor: c.superficie, borderRadius: 14, borderWidth: 1, borderColor: c.borde, paddingVertical: 6,
  },
  nombre: { fontSize: 13, color: c.tintaSuave, paddingHorizontal: 16, paddingVertical: 10 },
  opcion: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  opcionTexto: { fontSize: 15, fontWeight: '600', color: c.tinta },
}));
