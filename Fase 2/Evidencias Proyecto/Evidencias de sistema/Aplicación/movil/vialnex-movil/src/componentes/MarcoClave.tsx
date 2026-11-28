import { ReactNode } from 'react';
import { View, Text, KeyboardAvoidingView, Platform, StatusBar, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crearEstilos, useTema } from '../tema/tema';
import { Enlace, Insignia, Pasos, PieAcceso } from './Basicos';
import { BotonTema, Logo } from './Encabezado';

export type ModoClave = 'crear' | 'recuperar';

// Lo que cambia entre crear y recuperar: el icono, el título y el enlace de vuelta.
const MODO: Record<ModoClave, { icono: 'llave' | 'candadoAbierto'; titulo: string; pregunta: string }> = {
  crear: { icono: 'llave', titulo: 'Crea tu contraseña', pregunta: '¿Ya tienes contraseña?' },
  recuperar: { icono: 'candadoAbierto', titulo: 'Recupera tu acceso', pregunta: '¿Te acordaste?' },
};

// Estructura común de pedir y confirmar el código: franja con el logo, insignia, título, bajada,
// los tres pasos y, al pie, la vuelta al inicio de sesión.
export default function MarcoClave({
  modo, paso, bajada, volver, deshabilitado = false, children,
}: {
  modo: ModoClave;
  paso: 1 | 2 | 3;
  bajada: ReactNode;
  volver: () => void;
  deshabilitado?: boolean;
  children: ReactNode;
}) {
  const { c } = useTema();
  const s = useS();
  const insets = useSafeAreaInsets();
  const m = MODO[modo];
  return (
    <KeyboardAvoidingView style={s.pantalla} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 16 }} keyboardShouldPersistTaps="handled">
        <View style={[s.header, { paddingTop: insets.top + 6 }]}>
          <Logo />
          <BotonTema />
        </View>

        <View style={s.cuerpo}>
          <Insignia icono={m.icono} />
          <Text style={s.titulo}>{m.titulo}</Text>
          <Text style={s.bajada}>{bajada}</Text>
          <View style={s.pasos}>
            <Pasos paso={paso} />
          </View>

          {children}

          <View style={s.vuelta}>
            <Text style={s.vueltaTexto}>{m.pregunta} </Text>
            <Enlace texto="Inicia sesión" onPress={volver} deshabilitado={deshabilitado} />
          </View>
          <PieAcceso />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useS = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  header: {
    backgroundColor: c.encabezado, paddingHorizontal: 20, paddingBottom: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  cuerpo: { padding: 24 },
  titulo: { fontSize: 26, fontWeight: '700', color: c.tinta, marginTop: 16 },
  bajada: { fontSize: 14, color: c.tintaSuave, lineHeight: 20, marginTop: 6 },
  pasos: { marginTop: 20, marginBottom: 20 },
  vuelta: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: 16 },
  vueltaTexto: { fontSize: 14, color: c.tintaSuave },
}));
