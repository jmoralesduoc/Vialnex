import { View, Text } from 'react-native';
import { Barra } from './componentes/Basicos';
import { Avance } from './ordenes';
import { crearEstilos } from './tema/tema';

// Avance de una orden en la lista, con el mismo número principal que la tarjeta de la carga
// (ProgresoOrden): los bultos que faltan por subir. Todo sale de `avance`; nada se calcula acá.
export default function BarraAvance({ avance }: { avance: Avance }) {
  const { posiciones, cargadas, sinStock, danadas, bultos, bultosPendientes, porcentajeBultos } = avance;
  const s = useS();
  const incidencias = [
    sinStock > 0 ? `${sinStock} sin stock` : '',
    danadas > 0 ? `${danadas} ${danadas === 1 ? 'dañada' : 'dañadas'}` : '',
  ].filter(Boolean);
  return (
    <View style={s.bloque}>
      <Text style={s.avance}>
        {bultosPendientes === 0
          ? `Sin bultos por cargar · ${bultos} ${bultos === 1 ? 'bulto' : 'bultos'}`
          : `Faltan ${bultosPendientes} de ${bultos} ${bultos === 1 ? 'bulto' : 'bultos'}`}
      </Text>
      <Barra porcentaje={porcentajeBultos} numero={`${porcentajeBultos}%`} etiqueta="Bultos cargados" />
      <Text style={s.detalle}>
        {cargadas} de {posiciones} {posiciones === 1 ? 'posición cargada' : 'posiciones cargadas'}
        {incidencias.length ? ` · ${incidencias.join(' · ')}` : ''}
      </Text>
    </View>
  );
}

const useS = crearEstilos((c) => ({
  bloque: { gap: 6, marginTop: 12 },
  avance: { fontSize: 14, color: c.tinta, fontWeight: '600' },
  detalle: { fontSize: 12, color: c.tintaSuave },
}));
