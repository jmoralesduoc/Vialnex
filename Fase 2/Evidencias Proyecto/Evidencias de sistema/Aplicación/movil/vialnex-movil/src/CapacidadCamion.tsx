import { View, Text, ActivityIndicator } from 'react-native';
import { Barra, BotonPrincipal, Enlace, EtiquetaEstado, Tarjeta } from './componentes/Basicos';
import { ErrorCapacidad } from './useCapacidad';
import { colorNivel, nivelOcupacion, TEXTO_NIVEL, TONO_NIVEL } from './umbrales';
import { CapacidadVehiculo } from './vehiculos';
import { crearEstilos, useTema } from './tema/tema';

const SIN_INFO = 'Sin información';

const kg = (n: number | null) => (n == null ? SIN_INFO : `${n.toLocaleString('es-CL', { maximumFractionDigits: 0 })} kg`);
const m3 = (n: number | null) => (n == null ? SIN_INFO : `${n.toLocaleString('es-CL', { maximumFractionDigits: 2 })} m³`);
const pct = (n: number | null) => (n == null ? '—' : `${n.toLocaleString('es-CL')}%`);

// Tarjeta «Capacidad del camión»: la ocupación de TODO el vehículo, sumando las órdenes a bordo.
// Es otra cosa que el avance de la orden que se está cargando (ProgresoOrden): no se mezclan.
// Todos los números vienen de GET /v2/ordenes/:id/capacidad; lo que falta se dice, no se pone en cero.
export default function CapacidadCamion({
  patente,
  datos,
  cargando,
  error,
  onReintentar,
  onCambiar,
  deshabilitado = false,
}: {
  // La patente elegida, para mostrarla mientras llega la consulta.
  patente: string;
  datos: CapacidadVehiculo | null;
  cargando: boolean;
  error: ErrorCapacidad | null;
  onReintentar: () => void;
  onCambiar: () => void;
  deshabilitado?: boolean;
}) {
  const { c } = useTema();
  const s = useS();
  const nivel = datos ? nivelOcupacion(datos.porcentajePeso, datos.excedido) : 'desconocida';

  return (
    <Tarjeta estilo={s.tarjeta} accessibilityLabel="Capacidad del camión">
      <View style={s.fila}>
        <Text style={s.titulo}>Capacidad del camión</Text>
        {datos && <EtiquetaEstado texto={TEXTO_NIVEL[nivel]} tono={TONO_NIVEL[nivel]} />}
      </View>
      <Text style={s.patente}>{datos?.patente ?? patente}</Text>

      {!datos && cargando && (
        <View style={s.estado}>
          <ActivityIndicator color={c.primario} />
          <Text style={s.estadoTexto}>Consultando la capacidad…</Text>
        </View>
      )}

      {!datos && !cargando && error && (
        <View style={s.error} accessibilityLiveRegion="polite">
          <Text style={s.errorTitulo}>{error.titulo}</Text>
          <Text style={s.errorTexto}>{error.mensaje}</Text>
          <BotonPrincipal texto="Reintentar" onPress={onReintentar} tono="error" estilo={s.reintentar} />
        </View>
      )}

      {datos && (
        <>
          <Medida
            nombre="Peso"
            valor={`${kg(datos.pesoKg)} de ${kg(datos.capacidadKg)}`}
            porcentaje={datos.porcentajePeso}
            color={colorNivel(c, nivel)}
            disponible={kg(datos.pesoDisponibleKg)}
          />

          {/* Volumen nominal: solo con capacidad en m³; si no, se dice que falta. */}
          {datos.capacidadM3 == null ? (
            <View style={s.medida}>
              <View style={s.fila}>
                <Text style={s.medidaNombre}>Volumen</Text>
                <Text style={s.sinInfo}>{SIN_INFO}</Text>
              </View>
            </View>
          ) : (
            <Medida
              nombre="Volumen"
              valor={`${m3(datos.volumenM3)} de ${m3(datos.capacidadM3)}`}
              porcentaje={datos.porcentajeVolumen}
              color={colorNivel(c, nivelOcupacion(datos.porcentajeVolumen, false))}
              disponible={m3(datos.volumenDisponibleM3)}
            />
          )}

          <Text style={s.linea}>
            Órdenes a bordo: <Text style={s.lineaValor}>{datos.ordenesABordo}</Text>
            {datos.codigosOrdenes ? ` · ${datos.codigosOrdenes}` : ''}
          </Text>

          {datos.excedido && (
            <Text style={s.excedido} accessibilityLiveRegion="polite">
              Capacidad excedida: lo cargado supera lo que admite el camión.
            </Text>
          )}

          {/* Lo que no se pudo comprobar, tal como lo informa el servidor. */}
          {datos.sinDatos.length > 0 && (
            <View style={s.aviso}>
              <Text style={s.avisoTitulo}>Capacidad sin comprobar</Text>
              <Text style={s.avisoTexto}>Falta: {datos.sinDatos.join(', ')}</Text>
            </View>
          )}

          <Text style={s.linea}>
            El peso y el volumen no confirman que cada pieza entre por las medidas del furgón.
          </Text>
          {cargando && <Text style={s.actualizando}>Actualizando…</Text>}
        </>
      )}

      <View style={[s.fila, s.pie]}>
        <Text style={s.nota}>Estimado con las medidas del fabricante.</Text>
        <Enlace texto="Cambiar camión" onPress={onCambiar} deshabilitado={deshabilitado} />
      </View>
    </Tarjeta>
  );
}

// Una medida: nombre y valor arriba, la barra con su porcentaje y lo disponible debajo.
function Medida({
  nombre, valor, porcentaje, color, disponible,
}: { nombre: string; valor: string; porcentaje: number | null; color: string; disponible: string }) {
  const s = useS();
  return (
    <View style={s.medida} accessible accessibilityLabel={`${nombre}: ${valor}. Disponible: ${disponible}`}>
      <View style={s.fila}>
        <Text style={s.medidaNombre}>{nombre}</Text>
        <Text style={s.medidaValor}>{valor}</Text>
      </View>
      <Barra porcentaje={porcentaje} numero={pct(porcentaje)} color={color} etiqueta={`Ocupación por ${nombre.toLowerCase()}`} />
      <Text style={s.disponible}>Disponible: {disponible}</Text>
    </View>
  );
}

const useS = crearEstilos((c) => ({
  tarjeta: { gap: 10 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  titulo: { fontSize: 16, fontWeight: '700', color: c.tinta },
  patente: { fontSize: 13, color: c.tintaSuave, marginTop: -6 },
  estado: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  estadoTexto: { fontSize: 13, color: c.tintaSuave },
  error: { backgroundColor: c.errorFondo, borderRadius: 10, padding: 12, gap: 4 },
  errorTitulo: { color: c.errorTexto, fontSize: 13, fontWeight: '700' },
  errorTexto: { color: c.tinta, fontSize: 12, lineHeight: 17 },
  reintentar: { marginTop: 6 },
  medida: { gap: 6 },
  medidaNombre: { fontSize: 14, fontWeight: '600', color: c.tinta },
  medidaValor: { fontSize: 13, color: c.tinta },
  sinInfo: { fontSize: 13, color: c.tintaSuave },
  disponible: { fontSize: 12, color: c.tintaSuave },
  linea: { fontSize: 12, color: c.tintaSuave },
  lineaValor: { color: c.tinta, fontWeight: '700' },
  excedido: { color: c.errorTexto, fontSize: 12, fontWeight: '700' },
  aviso: { backgroundColor: c.avisoFondo, borderRadius: 10, padding: 10 },
  avisoTitulo: { color: c.avisoTexto, fontSize: 12, fontWeight: '700' },
  avisoTexto: { color: c.avisoTexto, fontSize: 12, marginTop: 2 },
  actualizando: { fontSize: 11, color: c.tintaSuave, textAlign: 'right' },
  pie: { borderTopWidth: 1, borderTopColor: c.borde, paddingTop: 4, flexWrap: 'nowrap' },
  nota: { fontSize: 12, color: c.tintaSuave, flexShrink: 1 },
}));
