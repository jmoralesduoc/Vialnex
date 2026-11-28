import { ComponentRef, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, PanResponder } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import { mensajeDeError } from './api';
import { BotonPrincipal, BotonSecundario, Hoja } from './componentes/Basicos';
import { crearEstilos, useTema } from './tema/tema';

// Firma de quien recibe: un trazo en pantalla que se guarda como PNG
// (liviano y con bordes limpios; como JPEG el trazo se ensucia).
export default function Firma({
  visible,
  onLista,
  onCerrar,
}: {
  visible: boolean;
  // uri local del PNG, listo para subir a /v2/archivos.
  onLista: (uri: string) => void;
  onCerrar: () => void;
}) {
  const [trazos, setTrazos] = useState<string[]>([]);
  const [actual, setActual] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const lienzo = useRef<ComponentRef<typeof View>>(null);
  // Ref: los eventos del dedo llegan más rápido de lo que React vuelve a dibujar.
  const enCurso = useRef('');
  const { c } = useTema();
  const s = useS();

  const dedo = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        enCurso.current = `M${x.toFixed(1)},${y.toFixed(1)}`;
        setActual(enCurso.current);
      },
      onPanResponderMove: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        enCurso.current += ` L${x.toFixed(1)},${y.toFixed(1)}`;
        setActual(enCurso.current);
      },
      onPanResponderRelease: () => {
        const t = enCurso.current;
        if (t) setTrazos((prev) => [...prev, t]);
        enCurso.current = '';
        setActual('');
      },
    })
  ).current;

  const borrar = () => {
    setTrazos([]);
    setActual('');
    setError('');
  };

  const usar = async () => {
    if (!trazos.length || guardando) return;
    setGuardando(true);
    setError('');
    try {
      const uri = await captureRef(lienzo, { format: 'png', quality: 1, result: 'tmpfile' });
      onLista(uri);
      borrar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCerrar}>
      <Hoja>
        <Text style={s.titulo}>Firma de quien recibe</Text>
        <Text style={s.sub}>Que firme con el dedo dentro del recuadro.</Text>

        {/* collapsable={false}: Android necesita la vista real para poder capturarla. */}
        <View ref={lienzo} collapsable={false} style={s.lienzo} {...dedo.panHandlers}>
          <Svg style={StyleSheet.absoluteFill}>
            {trazos.map((d, i) => (
              <Path key={i} d={d} stroke={c.trazo} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ))}
            {!!actual && (
              <Path d={actual} stroke={c.trazo} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </Svg>
          {!trazos.length && !actual && <Text style={s.marcaAgua}>Firme aquí</Text>}
        </View>

        {!!error && <Text style={s.error}>{error}</Text>}

        <View style={s.botones}>
          <BotonSecundario texto="Borrar" onPress={borrar} deshabilitado={guardando} estilo={s.mitad} />
          <BotonPrincipal
            texto="Usar esta firma"
            onPress={usar}
            deshabilitado={!trazos.length}
            cargando={guardando}
            estilo={s.mitad}
          />
        </View>
        <Pressable onPress={onCerrar} disabled={guardando} style={s.cancelar}>
          <Text style={s.cancelarTexto}>Cancelar</Text>
        </Pressable>
      </Hoja>
    </Modal>
  );
}

const useS = crearEstilos((c) => ({
  titulo: { fontSize: 20, fontWeight: '700', color: c.tinta },
  sub: { fontSize: 13, color: c.tintaSuave, marginTop: 4, marginBottom: 16 },
  // Papel blanco en los dos temas: la captura queda en el registro de la entrega.
  lienzo: { height: 260, borderWidth: 2, borderColor: c.borde, borderStyle: 'dashed', borderRadius: 14, backgroundColor: c.papel, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  marcaAgua: { color: c.marcaAgua, fontSize: 18, fontWeight: '600' },
  error: { color: c.errorTexto, fontSize: 13, fontWeight: '600', marginTop: 10, textAlign: 'center' },
  botones: { flexDirection: 'row', gap: 10, marginTop: 16 },
  mitad: { flex: 1 },
  cancelar: { alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: 6 },
  cancelarTexto: { color: c.tintaSuave, fontWeight: '700' },
}));
