import { useEffect, useState } from 'react';
import { View, Text, Pressable, Modal, FlatList, ActivityIndicator } from 'react-native';
import { ErrorApi, mensajeDeError } from './api';
import { listarVehiculos, Vehiculo } from './vehiculos';
import { BotonPrincipal, Hoja } from './componentes/Basicos';
import Icono from './componentes/Icono';
import { crearEstilos, useTema } from './tema/tema';

// Lista de patentes operativas. Quien la abre decide qué hacer con la elegida
// (POST /vehiculo al empezar o a mitad de carga, o vehiculo_id en el cierre).
export default function SelectorCamion({
  visible,
  titulo,
  explicacion,
  actualId,
  recargar,
  ocupado,
  error,
  onElegir,
  onCerrar,
}: {
  visible: boolean;
  titulo: string;
  explicacion?: string;
  actualId?: number;
  // La API dijo que la lista quedó vieja (VEHICULO_NO_EXISTE / VEHICULO_NO_OPERATIVO): pedirla de nuevo.
  recargar: boolean;
  ocupado: boolean;
  // Respuesta de la API al elegir (por ejemplo SUPERA_PESO al cambiar a uno más chico), tal cual.
  error: string;
  onElegir: (v: Vehiculo) => void;
  onCerrar: () => void;
}) {
  const [vehiculos, setVehiculos] = useState<Vehiculo[] | null>(null);
  const [errorLista, setErrorLista] = useState('');
  const [cargando, setCargando] = useState(false);
  const { c } = useTema();
  const s = useS();

  const cargar = async (forzar: boolean) => {
    setCargando(true);
    setErrorLista('');
    try {
      setVehiculos(await listarVehiculos(forzar));
    } catch (e) {
      setErrorLista(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (visible) cargar(recargar);
  }, [visible, recargar]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={() => { if (!ocupado) onCerrar(); }}>
      <Hoja estilo={s.panel}>
        <Text style={s.titulo}>{titulo}</Text>
        {!!explicacion && <Text style={s.explicacion}>{explicacion}</Text>}
        {!!error && <Text style={s.error}>{error}</Text>}

        {cargando && !vehiculos ? (
          <ActivityIndicator color={c.primario} size="large" style={{ marginVertical: 30 }} />
        ) : errorLista && !vehiculos ? (
          <View style={s.centro}>
            <Text style={s.error}>{errorLista}</Text>
            <BotonPrincipal texto="Reintentar" onPress={() => cargar(true)} estilo={s.reintentar} />
          </View>
        ) : (
          <FlatList
            data={vehiculos ?? []}
            keyExtractor={(v) => String(v.id)}
            style={s.lista}
            ListEmptyComponent={<Text style={s.vacio}>No hay camiones operativos.</Text>}
            renderItem={({ item }) => {
              const actual = item.id === actualId;
              return (
                <Pressable
                  onPress={() => onElegir(item)}
                  disabled={ocupado || actual}
                  style={[s.opcion, actual && s.opcionActual]}
                >
                  {/* etiqueta viene armada del servidor: se muestra tal cual. */}
                  <Text style={[s.opcionTexto, actual && s.opcionTextoActual]}>{item.etiqueta}</Text>
                  {actual && (
                    <View style={s.nota}>
                      <Text style={s.opcionNota}>En uso</Text>
                      <Icono nombre="visto" color={c.primario} tamano={18} />
                    </View>
                  )}
                </Pressable>
              );
            }}
          />
        )}

        {ocupado && <ActivityIndicator color={c.primario} style={{ marginTop: 10 }} />}

        <View style={s.pie}>
          <Pressable onPress={() => cargar(true)} disabled={ocupado || cargando} style={s.secundario}>
            <Text style={s.secundarioTexto}>Actualizar lista</Text>
          </Pressable>
          <Pressable onPress={onCerrar} disabled={ocupado} style={s.secundario}>
            <Text style={[s.secundarioTexto, { color: c.tintaSuave }]}>Cancelar</Text>
          </Pressable>
        </View>
      </Hoja>
    </Modal>
  );
}

const useS = crearEstilos((c) => ({
  panel: { maxHeight: '85%' },
  titulo: { color: c.tinta, fontWeight: '700', fontSize: 20 },
  explicacion: { color: c.tintaSuave, fontSize: 13, marginTop: 6, lineHeight: 19 },
  error: { color: c.errorTexto, fontSize: 13, fontWeight: '600', marginTop: 10, lineHeight: 19 },
  centro: { alignItems: 'center', paddingVertical: 20 },
  reintentar: { marginTop: 12 },
  lista: { marginTop: 12 },
  vacio: { color: c.tintaSuave, textAlign: 'center', marginVertical: 20 },
  opcion: {
    borderWidth: 1, borderColor: c.borde, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8,
    minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  opcionActual: { borderColor: c.primario, borderWidth: 2 },
  opcionTexto: { color: c.tinta, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  opcionTextoActual: { color: c.primario },
  nota: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 8 },
  opcionNota: { color: c.primario, fontSize: 12, fontWeight: '700' },
  pie: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  secundario: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  secundarioTexto: { color: c.primario, fontWeight: '700', fontSize: 14 },
}));
