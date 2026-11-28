import { ReactNode } from 'react';
import { View, Text, Pressable, StatusBar, StyleProp, ViewStyle, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crearEstilos, useTema } from '../tema/tema';
import Icono, { NombreIcono } from './Icono';

// Botón de icono de 44 × 44 para la franja oscura.
export function BotonEncabezado({
  icono, onPress, etiqueta, deshabilitado = false,
}: { icono: NombreIcono; onPress: () => void; etiqueta: string; deshabilitado?: boolean }) {
  const { c } = useTema();
  const s = useS();
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      hitSlop={4}
      style={({ pressed }) => [s.boton, pressed && s.botonPresionado, deshabilitado && { opacity: 0.45 }]}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
    >
      <Icono nombre={icono} color={c.sobreOscuro} />
    </Pressable>
  );
}

// El de tema va en todas las pantallas, siempre el último a la derecha.
export function BotonTema() {
  const { esquema, alternar } = useTema();
  return (
    <BotonEncabezado
      icono={esquema === 'oscuro' ? 'sol' : 'luna'}
      onPress={alternar}
      etiqueta={esquema === 'oscuro' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
    />
  );
}

// El logo oficial (assets/png-transparente). Va siempre sobre la franja oscura, en los dos temas:
// por eso la variante «claro», con «vial» en blanco. Es imagen y no texto: la letra de la marca no
// es la del teléfono. tamano: la altura de la letra; la imagen mide 1,55 veces eso.
const LOGO = require('../../assets/png-transparente/vialnex-claro-1024.png');
const LOGO_PROPORCION = 1024 / 346;

export function Logo({ tamano = 22 }: { tamano?: number }) {
  const alto = Math.round(tamano * 1.55);
  return (
    <Image
      source={LOGO}
      style={{ height: alto, width: Math.round(alto * LOGO_PROPORCION) }}
      resizeMode="contain"
      accessibilityRole="header"
      accessibilityLabel="vialNex"
    />
  );
}

// Franja superior oscura: ocupa el área segura de arriba. A la izquierda la vuelta (o el logo), a la
// derecha los iconos de la pantalla y el de tema; debajo, el título y su línea de contexto.
export default function Encabezado({
  volver,
  izquierda,
  acciones,
  titulo,
  contexto,
  children,
  estilo,
}: {
  volver?: { texto: string; onPress: () => void; deshabilitado?: boolean };
  izquierda?: ReactNode;
  acciones?: ReactNode;
  titulo?: string;
  contexto?: string;
  // Lo que va además sobre la franja (los contadores del inicio, por ejemplo).
  children?: ReactNode;
  estilo?: StyleProp<ViewStyle>;
}) {
  const { c } = useTema();
  const s = useS();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.franja, { paddingTop: insets.top + 6 }, estilo]}>
      <StatusBar barStyle="light-content" />
      <View style={s.fila}>
        {volver ? (
          <Pressable
            onPress={volver.onPress}
            disabled={volver.deshabilitado}
            hitSlop={8}
            style={s.volver}
            accessibilityRole="button"
          >
            <Text style={s.volverTexto}>‹ {volver.texto}</Text>
          </Pressable>
        ) : (
          <View style={s.izquierda}>{izquierda}</View>
        )}
        <View style={s.acciones}>
          {acciones}
          <BotonTema />
        </View>
      </View>
      {!!titulo && <Text style={s.titulo} numberOfLines={2}>{titulo}</Text>}
      {!!contexto && <Text style={s.contexto}>{contexto}</Text>}
      {children}
    </View>
  );
}

const useS = crearEstilos((c) => ({
  franja: { backgroundColor: c.encabezado, paddingHorizontal: 20, paddingBottom: 20 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48 },
  izquierda: { flexShrink: 1 },
  volver: { minHeight: 44, justifyContent: 'center', paddingRight: 12 },
  volverTexto: { color: c.sobreOscuro, fontSize: 15, fontWeight: '600' },
  acciones: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  boton: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  botonPresionado: { backgroundColor: c.encabezadoTarjeta },
  titulo: { color: c.sobreOscuro, fontSize: 26, fontWeight: '700', marginTop: 6 },
  contexto: { color: c.sobreOscuroSuave, fontSize: 13, marginTop: 4 },
}));
