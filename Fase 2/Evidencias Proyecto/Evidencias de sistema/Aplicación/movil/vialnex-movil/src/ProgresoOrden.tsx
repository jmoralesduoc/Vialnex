import { View, Text } from 'react-native';
import { Barra, Contador, Tarjeta } from './componentes/Basicos';
import { Avance } from './ordenes';
import { crearEstilos } from './tema/tema';

// Avance de la orden que se está cargando. Es solo de ESTA orden: no se mezcla con la ocupación
// del camión (CapacidadCamion), que suma todas las órdenes a bordo.
// TODAS las cifras salen de `avance` (del servidor), ninguna se calcula acá: si alguien escanea
// desde la web, la tarjeta no puede mostrar números que no suman.
// El número principal son los bultos por cargar: las posiciones cuentan escaneos, los bultos cuentan
// trabajo, y lo que el bodeguero quiere saber es cuánto le falta por subir.
export default function ProgresoOrden({ codigo, avance }: { codigo: string; avance: Avance }) {
  const {
    posiciones, cargadas, pendientes, sinStock, danadas, bultos, bultosPendientes, porcentaje, porcentajeBultos,
  } = avance;
  const s = useS();

  return (
    <Tarjeta estilo={s.tarjeta} accessibilityLabel={`Avance de la orden ${codigo}`}>
      <Text style={s.titulo}>Bultos por cargar</Text>
      <Text style={s.principal}>
        {bultosPendientes}
        <Text style={s.total}> de {bultos}</Text>
      </Text>

      <Barra porcentaje={porcentajeBultos} numero={`${porcentajeBultos}%`} etiqueta={`Bultos cargados de la orden ${codigo}`} />

      {/* En posiciones: segunda línea, rotulada. Los contadores de abajo también son posiciones. */}
      <Text style={s.secundario}>
        Posiciones: {cargadas} de {posiciones} ({porcentaje}%)
      </Text>

      <View style={s.contadores}>
        <Contador numero={cargadas} etiqueta="Cargados" />
        <Contador numero={pendientes} etiqueta="Pendientes" aviso />
        <Contador numero={sinStock} etiqueta="Sin stock" aviso />
        <Contador numero={danadas} etiqueta="Dañados" aviso />
      </View>
    </Tarjeta>
  );
}

const useS = crearEstilos((c) => ({
  tarjeta: { gap: 8 },
  titulo: { fontSize: 14, fontWeight: '600', color: c.tintaSuave },
  principal: { fontSize: 32, fontWeight: '700', color: c.tinta },
  total: { fontSize: 18, fontWeight: '600', color: c.tintaSuave },
  secundario: { fontSize: 12, color: c.tintaSuave },
  contadores: { flexDirection: 'row', gap: 6, marginTop: 4 },
}));
