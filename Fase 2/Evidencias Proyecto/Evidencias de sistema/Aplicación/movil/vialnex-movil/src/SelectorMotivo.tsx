import { useEffect, useState } from 'react';
import { View, Text, Pressable, Modal, SectionList, ActivityIndicator } from 'react-native';
import { ErrorApi, mensajeDeError } from './api';
import { agrupar, Motivo, motivos, responsabilidadLegible } from './motivos';
import { BotonPrincipal, Hoja } from './componentes/Basicos';
import Icono from './componentes/Icono';
import { crearEstilos, useTema } from './tema/tema';

// Motivos agrupados por responsabilidad. Se muestran todos: el conductor tiene que poder elegir
// «falla mecánica del vehículo» aunque lo deje mal parado.
export default function SelectorMotivo({
  visible,
  titulo,
  detalle,
  actualId,
  onElegir,
  onCerrar,
}: {
  visible: boolean;
  titulo: string;
  // Para qué es el motivo: un bulto («Microondas 20L») o la parada completa.
  detalle?: string;
  actualId?: number;
  onElegir: (m: Motivo) => void;
  onCerrar: () => void;
}) {
  const [lista, setLista] = useState<Motivo[] | null>(null);
  const [error, setError] = useState('');
  const { c } = useTema();
  const s = useS();

  const cargar = () => {
    setError('');
    motivos()
      .then(setLista)
      .catch((e) => setError(mensajeDeError(e)));
  };

  useEffect(() => {
    if (visible && !lista) cargar();
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCerrar}>
      <Hoja estilo={s.panel}>
        <Text style={s.titulo}>{titulo}</Text>
        {!!detalle && <Text style={s.detalle}>{detalle}</Text>}

        {!lista && !error && <ActivityIndicator color={c.primario} size="large" style={{ marginVertical: 30 }} />}

        {!lista && !!error && (
          <View style={s.centro}>
            <Text style={s.error}>{error}</Text>
            <BotonPrincipal texto="Reintentar" onPress={cargar} estilo={s.reintentar} />
          </View>
        )}

        {lista && (
          <SectionList
            sections={agrupar(lista)}
            keyExtractor={(m) => String(m.id)}
            style={s.lista}
            stickySectionHeadersEnabled={false}
            ListEmptyComponent={<Text style={s.vacio}>No hay motivos registrados.</Text>}
            renderSectionHeader={({ section }) => (
              <Text style={s.grupo}>{responsabilidadLegible(section.responsabilidad)}</Text>
            )}
            renderItem={({ item }) => {
              const actual = item.id === actualId;
              return (
                <Pressable onPress={() => onElegir(item)} style={[s.opcion, actual && s.opcionActual]}>
                  <Text style={[s.opcionTexto, actual && s.opcionTextoActual]}>{item.nombre}</Text>
                  {actual && <Icono nombre="visto" color={c.primario} tamano={18} />}
                </Pressable>
              );
            }}
          />
        )}

        <Pressable onPress={onCerrar} style={s.cancelar}>
          <Text style={s.cancelarTexto}>Cancelar</Text>
        </Pressable>
      </Hoja>
    </Modal>
  );
}

const useS = crearEstilos((c) => ({
  panel: { maxHeight: '85%' },
  titulo: { color: c.tinta, fontWeight: '700', fontSize: 20 },
  detalle: { color: c.tintaSuave, fontSize: 13, marginTop: 4 },
  centro: { alignItems: 'center', paddingVertical: 20 },
  error: { color: c.errorTexto, fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 19 },
  reintentar: { marginTop: 12 },
  lista: { marginTop: 8 },
  vacio: { color: c.tintaSuave, textAlign: 'center', marginVertical: 20 },
  grupo: { fontSize: 12, fontWeight: '700', color: c.tintaSuave, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 14, marginBottom: 6 },
  opcion: {
    borderWidth: 1, borderColor: c.borde, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8,
    minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8,
  },
  opcionActual: { borderColor: c.primario, borderWidth: 2 },
  opcionTexto: { color: c.tinta, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  opcionTextoActual: { color: c.primario },
  cancelar: { alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: 6 },
  cancelarTexto: { color: c.tintaSuave, fontWeight: '700' },
}));
