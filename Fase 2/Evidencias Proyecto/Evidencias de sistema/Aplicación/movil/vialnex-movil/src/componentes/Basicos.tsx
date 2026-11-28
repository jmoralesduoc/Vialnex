import { ComponentRef, forwardRef, ReactNode, useState } from 'react';
import {
  View, Text, TextInput, TextInputProps, Pressable, ActivityIndicator, StyleProp, ViewStyle, ViewProps, Linking,
} from 'react-native';
import Constants from 'expo-constants';
import { avisar } from '../dialogo';
import { parDeTono, Tono } from '../tema/colores';
import { crearEstilos, useTema } from '../tema/tema';
import Icono, { NombreIcono } from './Icono';

// Las piezas que se repiten en todas las pantallas (PROMPT_APP_DISENO.md, sección 2).

export function Tarjeta({ estilo, children, ...props }: ViewProps & { estilo?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const s = useS();
  return (
    <View style={[s.tarjeta, estilo]} {...props}>
      {children}
    </View>
  );
}

type PropsBoton = {
  texto: string;
  onPress: () => void;
  deshabilitado?: boolean;
  // Muestra la rueda en lugar del texto; el botón no responde mientras tanto.
  cargando?: boolean;
  // error: acciones que no se deshacen y salen mal paradas (parada fallida, «No se entregó nada»).
  tono?: 'primario' | 'error';
  icono?: NombreIcono;
  estilo?: StyleProp<ViewStyle>;
};

// Alto 48, ancho completo. Deshabilitado: fondo `borde` y texto `tintaSuave`.
export function BotonPrincipal({ texto, onPress, deshabilitado = false, cargando = false, tono = 'primario', icono, estilo }: PropsBoton) {
  const { c } = useTema();
  const s = useS();
  const fondo = tono === 'error' ? c.errorTexto : c.primario;
  const colorTexto = deshabilitado ? c.tintaSuave : tono === 'error' ? c.superficie : c.sobreOscuro;
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado || cargando}
      accessibilityRole="button"
      accessibilityState={{ disabled: deshabilitado || cargando, busy: cargando }}
      style={({ pressed }) => [
        s.boton,
        { backgroundColor: deshabilitado ? c.borde : fondo },
        pressed && { opacity: 0.85 },
        estilo,
      ]}
    >
      {cargando ? (
        <ActivityIndicator color={colorTexto} />
      ) : (
        <View style={s.botonFila}>
          {icono && <Icono nombre={icono} color={colorTexto} tamano={18} />}
          <Text style={[s.botonTexto, { color: colorTexto }]}>{texto}</Text>
        </View>
      )}
    </Pressable>
  );
}

// Mismo tamaño, fondo transparente, borde y texto `primario`.
export function BotonSecundario({ texto, onPress, deshabilitado = false, cargando = false, tono = 'primario', icono, estilo }: PropsBoton) {
  const { c } = useTema();
  const s = useS();
  const color = tono === 'error' ? c.errorTexto : c.primario;
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado || cargando}
      accessibilityRole="button"
      accessibilityState={{ disabled: deshabilitado || cargando, busy: cargando }}
      style={({ pressed }) => [
        s.boton,
        s.secundario,
        { borderColor: color },
        pressed && { backgroundColor: tono === 'error' ? c.errorFondo : c.exitoFondo },
        deshabilitado && { opacity: 0.45 },
        estilo,
      ]}
    >
      {cargando ? (
        <ActivityIndicator color={color} />
      ) : (
        <View style={s.botonFila}>
          {icono && <Icono nombre={icono} color={color} tamano={18} />}
          <Text style={[s.botonTexto, { color }]}>{texto}</Text>
        </View>
      )}
    </Pressable>
  );
}

// Texto tocable en `primario`, con 44 de alto aunque la letra sea chica.
export function Enlace({
  texto, onPress, deshabilitado = false, estilo, negrita = true,
}: { texto: string; onPress: () => void; deshabilitado?: boolean; estilo?: StyleProp<ViewStyle>; negrita?: boolean }) {
  const s = useS();
  return (
    <Pressable onPress={onPress} disabled={deshabilitado} hitSlop={8} style={[s.enlace, estilo]} accessibilityRole="link">
      <Text style={[s.enlaceTexto, !negrita && { fontWeight: '500' }, deshabilitado && { opacity: 0.45 }]}>{texto}</Text>
    </Pressable>
  );
}

// Alto 48, icono a la izquierda; al enfocarse el borde pasa a `primario`.
// `secreto`: agrega el ojo a la derecha para mostrar u ocultar la contraseña.
// El ref llega al TextInput: el campo de escaneo lo usa para recuperar el foco.
export const Campo = forwardRef<
  ComponentRef<typeof TextInput>,
  TextInputProps & { icono?: NombreIcono; secreto?: boolean; derecha?: ReactNode; estiloCaja?: StyleProp<ViewStyle> }
>(function Campo({ icono, secreto = false, derecha, estiloCaja, style, onFocus, onBlur, editable, secureTextEntry, ...props }, ref) {
  const { c } = useTema();
  const s = useS();
  const [enfocado, setEnfocado] = useState(false);
  const [verClave, setVerClave] = useState(false);
  const ocultar = secreto ? !verClave : secureTextEntry;
  return (
    <View
      style={[
        s.campo,
        enfocado && { borderColor: c.primario },
        editable === false && { opacity: 0.7 },
        estiloCaja,
      ]}
    >
      {icono && <Icono nombre={icono} color={c.tintaSuave} tamano={18} />}
      <TextInput
        ref={ref}
        style={[s.campoTexto, style]}
        placeholderTextColor={c.tintaSuave}
        editable={editable}
        secureTextEntry={ocultar}
        onFocus={(e) => {
          setEnfocado(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setEnfocado(false);
          onBlur?.(e);
        }}
        {...props}
      />
      {secreto ? (
        <Pressable
          onPress={() => setVerClave((v) => !v)}
          hitSlop={8}
          style={s.ojo}
          accessibilityRole="button"
          accessibilityLabel={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          <Icono nombre={verClave ? 'ojoCerrado' : 'ojo'} color={c.tintaSuave} tamano={18} />
        </Pressable>
      ) : (
        derecha
      )}
    </View>
  );
});

export function Etiqueta({ texto, estilo }: { texto: string; estilo?: StyleProp<ViewStyle> }) {
  const s = useS();
  return (
    <View style={estilo}>
      <Text style={s.etiqueta}>{texto}</Text>
    </View>
  );
}

// Etiqueta de estado: texto chico, relleno 4 × 10, esquinas redondas, par texto/fondo del tono.
export function EtiquetaEstado({ texto, tono }: { texto: string; tono: Tono }) {
  const { c } = useTema();
  const s = useS();
  const par = parDeTono(c, tono);
  return (
    <View style={[s.estado, { backgroundColor: par.fondo }]}>
      <Text style={[s.estadoTexto, { color: par.texto }]}>{texto}</Text>
    </View>
  );
}

// Barra de avance: alto 6, pista `borde`, relleno `primario`. Siempre con su número al lado.
// porcentaje null: no hay dato; la pista queda punteada y vacía, nunca en cero.
export function Barra({
  porcentaje, numero, color, etiqueta,
}: { porcentaje: number | null; numero: string; color?: string; etiqueta?: string }) {
  const { c } = useTema();
  const s = useS();
  const conDato = porcentaje != null;
  const ancho = conDato ? Math.min(100, Math.max(0, porcentaje)) : 0;
  return (
    <View
      style={s.barraFila}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={etiqueta}
      accessibilityValue={conDato ? { min: 0, max: 100, now: ancho } : { text: numero }}
    >
      <View style={[s.barra, !conDato && s.barraSinDato]}>
        {conDato && <View style={[s.barraLlena, { width: `${ancho}%`, backgroundColor: color ?? c.primario }]} />}
      </View>
      <Text style={s.barraNumero}>{numero}</Text>
    </View>
  );
}

// Un número grande y su etiqueta debajo. En cero va en `tintaSuave` para no competir.
// sobreOscuro: dentro del encabezado (los contadores del inicio).
export function Contador({
  numero, etiqueta, aviso = false, sobreOscuro = false, estilo,
}: { numero: number; etiqueta: string; aviso?: boolean; sobreOscuro?: boolean; estilo?: StyleProp<ViewStyle> }) {
  const { c } = useTema();
  const s = useS();
  const color = sobreOscuro
    ? numero === 0 ? c.sobreOscuroSuave : aviso ? c.avisoSobreOscuro : c.sobreOscuro
    : numero === 0 ? c.tintaSuave : aviso ? c.avisoTexto : c.tinta;
  return (
    <View
      style={[s.contador, sobreOscuro && s.contadorOscuro, aviso && !sobreOscuro && numero > 0 && { backgroundColor: c.avisoFondo }, estilo]}
      accessible
      accessibilityLabel={`${etiqueta}: ${numero}`}
    >
      <Text style={[s.contadorNumero, { color }]}>{numero}</Text>
      <Text style={[s.contadorEtiqueta, sobreOscuro && { color: c.sobreOscuroSuave }]}>{etiqueta}</Text>
    </View>
  );
}

// Insignia cuadrada con un icono, al inicio de las pantallas de contraseña.
export function Insignia({ icono }: { icono: NombreIcono }) {
  const { c } = useTema();
  const s = useS();
  return (
    <View style={s.insignia}>
      <Icono nombre={icono} color={c.primario} tamano={24} />
    </View>
  );
}

// Correo → Código → Contraseña. El paso actual en `primario` y negrita.
export function Pasos({ paso }: { paso: 1 | 2 | 3 }) {
  const { c } = useTema();
  const s = useS();
  const nombres = ['Correo', 'Código', 'Contraseña'];
  return (
    <View style={s.pasos} accessible accessibilityLabel={`Paso ${paso} de 3: ${nombres[paso - 1]}`}>
      <View style={s.pasosFila}>
        {nombres.map((n, i) => (
          <Text key={n} style={[s.paso, i + 1 === paso && { color: c.primario, fontWeight: '700' }]}>
            {i + 1} · {n}
          </Text>
        ))}
      </View>
      <View style={s.barra}>
        <View style={[s.barraLlena, { width: `${(paso / 3) * 100}%`, backgroundColor: c.primario }]} />
      </View>
    </View>
  );
}

// Hoja que sube desde abajo (selectores y firma): velo detrás, esquinas superiores de 16, fondo
// `superficie` y la barra de arrastre gris centrada arriba. Va dentro de un Modal transparente.
export function Hoja({ children, estilo }: { children?: ReactNode; estilo?: StyleProp<ViewStyle> }) {
  const s = useS();
  return (
    <View style={s.hojaVelo}>
      <View style={[s.hoja, estilo]}>
        <View style={s.hojaAsa} />
        {children}
      </View>
    </View>
  );
}

// Pie de las pantallas de acceso: el contacto de soporte y la versión, que sale de app.json.
export const CORREO_SOPORTE = 'soporte@vialnex.app';

export function PieAcceso() {
  const s = useS();
  const version = Constants.expoConfig?.version ?? '';
  // Sin app de correo en el teléfono, openURL falla: se muestra la dirección para escribirla a mano.
  const escribir = () =>
    Linking.openURL(`mailto:${CORREO_SOPORTE}`).catch(() =>
      avisar('Contacta a soporte', `Escríbenos a ${CORREO_SOPORTE}`)
    );
  return (
    <View style={s.pie}>
      <View style={s.pieFila}>
        <Text style={s.pieTexto}>¿Problemas para ingresar?</Text>
        <Enlace texto="Contacta a soporte" onPress={escribir} estilo={s.pieEnlace} />
      </View>
      <Text style={s.pieTexto}>© 2026 vialNex{version ? ` · v${version}` : ''}</Text>
    </View>
  );
}

const useS = crearEstilos((c) => ({
  tarjeta: { backgroundColor: c.superficie, borderRadius: 14, borderWidth: 1, borderColor: c.borde, padding: 16 },
  boton: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, alignSelf: 'stretch' },
  secundario: { backgroundColor: 'transparent', borderWidth: 1 },
  botonFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  botonTexto: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  enlace: { minHeight: 44, justifyContent: 'center' },
  enlaceTexto: { color: c.primario, fontSize: 14, fontWeight: '700' },
  campo: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: 12,
    borderWidth: 1, borderColor: c.borde, backgroundColor: c.superficie, paddingHorizontal: 14,
  },
  campoTexto: { flex: 1, fontSize: 15, color: c.tinta, paddingVertical: 12 },
  ojo: { minHeight: 44, minWidth: 36, alignItems: 'center', justifyContent: 'center' },
  etiqueta: { fontSize: 13, fontWeight: '600', color: c.tinta, marginBottom: 6 },
  estado: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  estadoTexto: { fontSize: 12, fontWeight: '700' },
  barraFila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barra: { flex: 1, height: 6, borderRadius: 999, backgroundColor: c.borde, overflow: 'hidden' },
  barraSinDato: { backgroundColor: 'transparent', borderWidth: 1, borderStyle: 'dashed', borderColor: c.tintaSuave },
  barraLlena: { height: 6, borderRadius: 999 },
  barraNumero: { fontSize: 13, fontWeight: '700', color: c.tinta, minWidth: 40, textAlign: 'right' },
  contador: { flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12 },
  contadorOscuro: { backgroundColor: c.encabezadoTarjeta, borderWidth: 1, borderColor: c.encabezadoBorde },
  contadorNumero: { fontSize: 24, fontWeight: '700' },
  contadorEtiqueta: { fontSize: 12, color: c.tintaSuave, marginTop: 2, textAlign: 'center' },
  insignia: { width: 48, height: 48, borderRadius: 14, backgroundColor: c.exitoFondo, alignItems: 'center', justifyContent: 'center' },
  pasos: { gap: 8 },
  pasosFila: { flexDirection: 'row', justifyContent: 'space-between' },
  paso: { fontSize: 12, color: c.tintaSuave },
  pie: { alignItems: 'center', gap: 4, paddingTop: 28, paddingBottom: 8 },
  hojaVelo: { flex: 1, backgroundColor: c.velo, justifyContent: 'flex-end' },
  hoja: {
    backgroundColor: c.superficie, borderTopLeftRadius: 16, borderTopRightRadius: 16,
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, maxHeight: '90%',
  },
  hojaAsa: { alignSelf: 'center', width: 40, height: 4, borderRadius: 999, backgroundColor: c.borde, marginBottom: 14 },
  pieFila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 4 },
  pieEnlace: { paddingHorizontal: 2 },
  pieTexto: { fontSize: 12, color: c.tintaSuave, textAlign: 'center' },
}));
