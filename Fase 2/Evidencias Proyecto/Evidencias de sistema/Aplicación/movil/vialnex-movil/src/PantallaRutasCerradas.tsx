import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ErrorApi, mensajeDeError } from './api';
import { BotonSecundario, EtiquetaEstado, Insignia, Tarjeta } from './componentes/Basicos';
import Encabezado from './componentes/Encabezado';
import SinFichaConductor from './componentes/SinFichaConductor';
import { desdeIso, fechaCorta, fechaIso, fechaLarga, horaCorta, sumarDias } from './formato';
import { misRutasCerradas, RutaCerrada } from './rutas';
import { crearEstilos, useTema } from './tema/tema';

// El mismo tope que la API (PROMPT_API_CIERRE_Y_REPORTE.md, sección 3): más que un mes es un
// reporte de despacho, no del conductor.
const MAX_DIAS = 31;

const hoy = () => sumarDias(new Date(), 0);
const diasEntre = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);

// Atajos: lo que más se consulta. «Este mes» va del 1 a hoy.
const ATAJOS: { texto: string; rango: () => [Date, Date] }[] = [
  { texto: 'Hoy', rango: () => [hoy(), hoy()] },
  { texto: 'Ayer', rango: () => [sumarDias(hoy(), -1), sumarDias(hoy(), -1)] },
  { texto: '7 días', rango: () => [sumarDias(hoy(), -6), hoy()] },
  { texto: 'Este mes', rango: () => [new Date(hoy().getFullYear(), hoy().getMonth(), 1), hoy()] },
];

// «2026-10-23T14:05:00Z» → «14:05» en la hora del teléfono.
const horaDe = (instante: string | null) => {
  if (!instante) return null;
  const d = new Date(instante);
  return isNaN(d.getTime()) ? null : horaCorta(d);
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Reporte de las rutas que el conductor ya cerró, entre dos fechas. Solo consulta: lo registrado
// no se corrige desde la app. Fechas con ‹ › y atajos, no un calendario: se usa con guantes y no
// hace falta otra librería nativa.
export default function PantallaRutasCerradas({ volver, correo }: { volver: () => void; correo: string }) {
  const { c } = useTema();
  const s = useS();
  const [desde, setDesde] = useState(() => sumarDias(hoy(), -6));
  const [hasta, setHasta] = useState(hoy);
  const [rutas, setRutas] = useState<RutaCerrada[] | null>(null);
  const [error, setError] = useState('');
  // SIN_PERSONAL: sin ficha de conductor no hay de quién buscar rutas. Se explica, no va en rojo.
  const [sinFicha, setSinFicha] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [abierta, setAbierta] = useState<number | null>(null);
  // Al tocar ‹ › seguido salen varias consultas: solo cuenta la última.
  const ultima = useRef(0);

  const cargar = useCallback(async () => {
    const esta = ++ultima.current;
    setError('');
    setSinFicha(false);
    try {
      const datos = await misRutasCerradas(fechaIso(desde), fechaIso(hasta));
      if (esta === ultima.current) setRutas(datos);
    } catch (e) {
      if (esta !== ultima.current) return;
      setRutas(null);
      if (e instanceof ErrorApi && e.codigo === 'SIN_PERSONAL') {
        setSinFicha(true);
        return;
      }
      // 404 sin código: la API desplegada todavía no tiene el reporte.
      if (e instanceof ErrorApi && e.status === 404 && !e.codigo) {
        setError('El reporte de rutas cerradas todavía no está disponible en el servidor. Avisa a soporte.');
      } else {
        setError(mensajeDeError(e));
      }
    }
  }, [desde, hasta]);

  useEffect(() => {
    setCargando(true);
    cargar().finally(() => setCargando(false));
  }, [cargar]);

  const refrescar = () => {
    setRefrescando(true);
    cargar().finally(() => setRefrescando(false));
  };

  // Mueve un extremo del rango. Nunca después de hoy; si se cruza con el otro extremo, o el rango
  // pasa de MAX_DIAS, el otro extremo lo acompaña.
  const moverDesde = (dias: number) => {
    const nuevo = sumarDias(desde, dias);
    if (nuevo > hoy()) return;
    setDesde(nuevo);
    if (nuevo > hasta) setHasta(nuevo);
    else if (diasEntre(nuevo, hasta) >= MAX_DIAS) setHasta(sumarDias(nuevo, MAX_DIAS - 1));
  };
  const moverHasta = (dias: number) => {
    const nuevo = sumarDias(hasta, dias);
    if (nuevo > hoy()) return;
    setHasta(nuevo);
    if (nuevo < desde) setDesde(nuevo);
    else if (diasEntre(desde, nuevo) >= MAX_DIAS) setDesde(sumarDias(nuevo, -(MAX_DIAS - 1)));
  };

  const usarAtajo = (rango: () => [Date, Date]) => {
    const [a, b] = rango();
    setDesde(a);
    setHasta(b);
  };
  const atajoActivo = (rango: () => [Date, Date]) => {
    const [a, b] = rango();
    return fechaIso(a) === fechaIso(desde) && fechaIso(b) === fechaIso(hasta);
  };

  const mismoDia = fechaIso(desde) === fechaIso(hasta);
  const contexto = mismoDia ? fechaLarga(desde) : `${fechaCorta(desde)} – ${fechaCorta(hasta)}`;

  // Totales del rango, sumados de lo que llegó.
  const todas = (rutas ?? []).flatMap((r) => r.paradas);
  const entregadas = todas.filter((p) => p.resultado === 'entregada').length;
  const fallidas = todas.length - entregadas;
  const bultosEntregados = todas.reduce((a, p) => a + p.bultosEntregados, 0);
  const bultosDevueltos = todas.reduce((a, p) => a + p.bultosDevueltos, 0);

  const filtro = (
    <Tarjeta estilo={s.filtro}>
      <SelectorFecha etiqueta="Desde" fecha={desde} onMover={moverDesde} puedeAvanzar={desde < hoy()} />
      <SelectorFecha etiqueta="Hasta" fecha={hasta} onMover={moverHasta} puedeAvanzar={hasta < hoy()} />
      <View style={s.atajos}>
        {ATAJOS.map((a) => {
          const activo = atajoActivo(a.rango);
          return (
            <Pressable
              key={a.texto}
              onPress={() => usarAtajo(a.rango)}
              style={[s.atajo, activo && s.atajoActivo]}
              accessibilityRole="button"
              accessibilityState={{ selected: activo }}
            >
              <Text style={[s.atajoTexto, activo && s.atajoTextoActivo]}>{a.texto}</Text>
            </Pressable>
          );
        })}
      </View>
    </Tarjeta>
  );

  const resumen = rutas && rutas.length > 0 && (
    <View style={s.resumen}>
      <Text style={s.resumenTitulo}>
        {plural(rutas.length, 'ruta cerrada', 'rutas cerradas')} · {plural(todas.length, 'parada', 'paradas')}
      </Text>
      <View style={s.cifras}>
        <Cifra valor={entregadas} texto={entregadas === 1 ? 'entregada' : 'entregadas'} tono="exito" />
        <Cifra valor={fallidas} texto={fallidas === 1 ? 'no entregada' : 'no entregadas'} tono="error" />
      </View>
      <Text style={s.detalle}>
        Bultos: {bultosEntregados} entregados · {bultosDevueltos} devueltos
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={s.pantalla} edges={['bottom']}>
      <Encabezado volver={{ texto: 'Ruta', onPress: volver }} titulo="Rutas cerradas" contexto={contexto} />
      <FlatList
        data={rutas ?? []}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={s.lista}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} colors={[c.primario]} tintColor={c.primario} />}
        ListHeaderComponent={
          <View>
            {filtro}
            {cargando ? <ActivityIndicator color={c.primario} size="large" style={s.rueda} /> : resumen}
          </View>
        }
        ListEmptyComponent={
          cargando ? undefined : sinFicha ? (
            <SinFichaConductor correo={correo} onReintentar={refrescar} />
          ) : error ? (
            <View style={s.centro}>
              <Text style={s.error}>{error}</Text>
              <BotonSecundario texto="Reintentar" onPress={refrescar} estilo={s.boton} />
            </View>
          ) : (
            <View style={s.centro}>
              <Insignia icono="camion" />
              <Text style={s.vacio}>
                {mismoDia ? 'Ese día no cerraste rutas.' : 'No cerraste rutas entre esas fechas.'}
              </Text>
            </View>
          )
        }
        renderItem={({ item }) =>
          cargando ? null : (
            <FilaRuta ruta={item} abierta={abierta === item.id} onPress={() => setAbierta(abierta === item.id ? null : item.id)} />
          )
        }
      />
    </SafeAreaView>
  );
}

function SelectorFecha({
  etiqueta, fecha, onMover, puedeAvanzar,
}: { etiqueta: string; fecha: Date; onMover: (dias: number) => void; puedeAvanzar: boolean }) {
  const s = useS();
  return (
    <View style={s.selector}>
      <Text style={s.selectorEtiqueta}>{etiqueta}</Text>
      <Pressable onPress={() => onMover(-1)} style={s.paso} accessibilityRole="button" accessibilityLabel={`${etiqueta}: día anterior`}>
        <Text style={s.pasoTexto}>‹</Text>
      </Pressable>
      <Text style={s.selectorFecha}>{fechaLarga(fecha)}</Text>
      <Pressable
        onPress={() => onMover(1)}
        disabled={!puedeAvanzar}
        style={[s.paso, !puedeAvanzar && s.pasoInactivo]}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: día siguiente`}
      >
        <Text style={s.pasoTexto}>›</Text>
      </Pressable>
    </View>
  );
}

function Cifra({ valor, texto, tono }: { valor: number; texto: string; tono: 'exito' | 'error' }) {
  const s = useS();
  const { c } = useTema();
  return (
    <View style={[s.cifra, { backgroundColor: tono === 'exito' ? c.exitoFondo : c.errorFondo }]}>
      <Text style={[s.cifraValor, { color: tono === 'exito' ? c.exitoTexto : c.errorTexto }]}>{valor}</Text>
      <Text style={[s.cifraTexto, { color: tono === 'exito' ? c.exitoTexto : c.errorTexto }]}>{texto}</Text>
    </View>
  );
}

function FilaRuta({ ruta, abierta, onPress }: { ruta: RutaCerrada; abierta: boolean; onPress: () => void }) {
  const s = useS();
  const entregadas = ruta.paradas.filter((p) => p.resultado === 'entregada').length;
  const fallidas = ruta.paradas.length - entregadas;
  const fecha = desdeIso(ruta.fecha);
  const salida = horaDe(ruta.salidaEn), cierre = horaDe(ruta.cierreEn);
  const horario = salida && cierre ? `${salida}–${cierre}` : salida ? `salió ${salida}` : cierre ? `cerró ${cierre}` : null;
  const camion = [ruta.vehiculo.patente, [ruta.vehiculo.marca, ruta.vehiculo.modelo].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={s.tarjeta}>
      <Pressable onPress={onPress} style={s.cabezaRuta} accessibilityRole="button" accessibilityState={{ expanded: abierta }}>
        <View style={s.fila}>
          <Text style={s.codigo}>Ruta {ruta.codigo}</Text>
          <Text style={s.detalle}>{abierta ? 'Ocultar ▲' : 'Ver paradas ▼'}</Text>
        </View>
        <Text style={s.detalle}>
          {fecha ? fechaLarga(fecha) : ruta.fecha}
          {horario ? ` · ${horario}` : ''}
        </Text>
        <Text style={s.detalle}>Camión {camion}</Text>
        <View style={s.etiquetas}>
          <EtiquetaEstado texto={plural(entregadas, 'entregada', 'entregadas')} tono="exito" />
          {fallidas > 0 && <EtiquetaEstado texto={plural(fallidas, 'no entregada', 'no entregadas')} tono="error" />}
        </View>
      </Pressable>

      {abierta &&
        ruta.paradas.map((p) => (
          <View key={p.id} style={s.parada}>
            <Text style={s.numero}>{p.secuencia}</Text>
            <View style={{ flex: 1 }}>
              <View style={s.fila}>
                <Text style={s.cliente} numberOfLines={1}>{p.cliente}</Text>
                <EtiquetaEstado
                  texto={p.resultado === 'entregada' ? (p.bultosDevueltos > 0 ? 'Parcial' : 'Entregada') : 'No entregada'}
                  tono={p.resultado === 'entregada' ? (p.bultosDevueltos > 0 ? 'aviso' : 'exito') : 'error'}
                />
              </View>
              <Text style={s.detalle}>
                {[p.guia, p.comuna].filter(Boolean).join(' · ')} · {p.bultosEntregados} entregados
                {p.bultosDevueltos > 0 ? ` · ${p.bultosDevueltos} devueltos` : ''}
              </Text>
              {!!p.motivo && <Text style={s.motivo}>Motivo: {p.motivo}</Text>}
            </View>
          </View>
        ))}
    </View>
  );
}

const useS = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  lista: { padding: 20 },
  rueda: { marginTop: 30 },
  centro: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 30, gap: 10 },
  error: { color: c.errorTexto, fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 19 },
  boton: { alignSelf: 'stretch' },
  vacio: { textAlign: 'center', color: c.tintaSuave, fontSize: 13 },
  filtro: { marginBottom: 16, gap: 6 },
  selector: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  selectorEtiqueta: { width: 52, fontSize: 12, fontWeight: '700', color: c.tintaSuave, textTransform: 'uppercase' },
  selectorFecha: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600', color: c.tinta },
  // 48 px: se usa con guantes.
  paso: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: c.borde },
  pasoInactivo: { opacity: 0.25 },
  pasoTexto: { fontSize: 24, color: c.primario, fontWeight: '700' },
  atajos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  atajo: {
    minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: c.borde,
    alignItems: 'center', justifyContent: 'center',
  },
  atajoActivo: { backgroundColor: c.primario, borderColor: c.primario },
  atajoTexto: { fontSize: 13, fontWeight: '600', color: c.tinta },
  atajoTextoActivo: { color: c.sobreOscuro },
  resumen: { marginBottom: 14, gap: 8 },
  resumenTitulo: { fontSize: 12, fontWeight: '700', color: c.tintaSuave, textTransform: 'uppercase', letterSpacing: 0.5 },
  cifras: { flexDirection: 'row', gap: 10 },
  cifra: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  cifraValor: { fontSize: 24, fontWeight: '800' },
  cifraTexto: { fontSize: 12, fontWeight: '600' },
  tarjeta: { borderWidth: 1, borderColor: c.borde, borderRadius: 14, marginBottom: 12, backgroundColor: c.superficie, overflow: 'hidden' },
  cabezaRuta: { padding: 14, minHeight: 44 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  codigo: { fontSize: 16, fontWeight: '700', color: c.tinta },
  detalle: { fontSize: 12, color: c.tintaSuave, marginTop: 4 },
  etiquetas: { flexDirection: 'row', gap: 8, marginTop: 8 },
  parada: { flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.borde, backgroundColor: c.fondo },
  numero: { width: 24, fontSize: 14, fontWeight: '700', color: c.primario, textAlign: 'center' },
  cliente: { fontSize: 14, fontWeight: '700', color: c.tinta, flexShrink: 1 },
  motivo: { fontSize: 12, color: c.errorTexto, marginTop: 4 },
}));
