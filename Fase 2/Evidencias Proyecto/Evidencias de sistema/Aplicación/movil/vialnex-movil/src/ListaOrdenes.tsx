import { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, Pressable, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { ErrorApi, mensajeDeError } from './api';
import BarraAvance from './BarraAvance';
import { BotonPrincipal, Contador, EtiquetaEstado } from './componentes/Basicos';
import Icono from './componentes/Icono';
import { horaCorta } from './formato';
import { OrdenResumen, ordenesEnBodega, Pagina } from './ordenes';
import { Tono } from './tema/colores';
import { crearEstilos, useTema } from './tema/tema';

// El estado lo dice la API (cerrable, sinCarga): la pantalla no deduce cuándo se puede cerrar,
// para que no discrepe en silencio el día que esa regla cambie allá.
type EstadoLista = 'sinCarga' | 'lista' | 'proceso';
const estadoDe = (o: OrdenResumen): EstadoLista =>
  o.avance.sinCarga ? 'sinCarga' : o.avance.cerrable ? 'lista' : 'proceso';
const ETIQUETA: Record<EstadoLista, { texto: string; tono: Tono }> = {
  sinCarga: { texto: 'Sin carga', tono: 'aviso' },
  lista: { texto: 'Lista', tono: 'exito' },
  proceso: { texto: 'En proceso', tono: 'info' },
};

type Filtro = 'todas' | EstadoLista;

// Cola de órdenes de la bodega. Abre cada orden por su código, el que está impreso en el papel.
export default function ListaOrdenes({ onAbrir }: { onAbrir: (codigo: string) => void }) {
  const [pagina, setPagina] = useState<Pagina<OrdenResumen> | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [actualizada, setActualizada] = useState<Date | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const { c } = useTema();
  const s = useS();

  const cargar = useCallback(async () => {
    setError('');
    try {
      setPagina(await ordenesEnBodega());
      setActualizada(new Date());
    } catch (e) {
      // Falló la petición: es distinto de una lista vacía, que es el estado normal al terminar el día.
      setError(mensajeDeError(e));
    }
  }, []);

  useEffect(() => {
    cargar().finally(() => setCargando(false));
  }, [cargar]);

  const refrescar = () => {
    setRefrescando(true);
    cargar().finally(() => setRefrescando(false));
  };

  const reintentar = () => {
    setCargando(true);
    cargar().finally(() => setCargando(false));
  };

  if (cargando) {
    return (
      <View style={s.centro}>
        <ActivityIndicator color={c.primario} size="large" />
      </View>
    );
  }

  // Sin datos que mostrar y con error: pantalla de error. Si ya había lista, se conserva y el error va arriba.
  if (error && !pagina) {
    return (
      <View style={s.centro}>
        <Text style={s.centroTitulo}>No se pudo cargar la lista</Text>
        <Text style={s.error}>{error}</Text>
        <BotonPrincipal texto="Reintentar" onPress={reintentar} estilo={s.botonCentro} />
      </View>
    );
  }

  const ordenes = pagina?.datos ?? [];
  const faltan = (pagina?.total ?? 0) - ordenes.length;
  // Cuántas hay con cada etiqueta, las mismas que lleva cada tarjeta.
  const cuenta: Record<EstadoLista, number> = { sinCarga: 0, lista: 0, proceso: 0 };
  for (const o of ordenes) cuenta[estadoDe(o)] += 1;
  const visibles = filtro === 'todas' ? ordenes : ordenes.filter((o) => estadoDe(o) === filtro);
  const fichas: { filtro: Filtro; texto: string; n: number }[] = [
    { filtro: 'todas', texto: 'Todas', n: ordenes.length },
    { filtro: 'proceso', texto: 'En proceso', n: cuenta.proceso },
    { filtro: 'lista', texto: 'Listas', n: cuenta.lista },
    // Sin carga es la excepción: su ficha aparece solo si hay alguna (o si es la elegida).
    ...(cuenta.sinCarga > 0 || filtro === 'sinCarga'
      ? [{ filtro: 'sinCarga' as const, texto: 'Sin carga', n: cuenta.sinCarga }]
      : []),
  ];

  return (
    <View style={{ flex: 1 }}>
      {/* Sigue la franja oscura del encabezado. */}
      <View style={s.banda}>
        <Contador numero={pagina?.total ?? 0} etiqueta="Por cargar" sobreOscuro />
        <Contador numero={cuenta.proceso} etiqueta="En proceso" sobreOscuro />
        <Contador numero={cuenta.lista} etiqueta="Listas" sobreOscuro />
      </View>

      <FlatList
        data={visibles}
        keyExtractor={(o) => String(o.id)}
        contentContainerStyle={s.lista}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} colors={[c.primario]} tintColor={c.primario} />}
        ListHeaderComponent={
          <>
            {!!error && <Text style={[s.error, s.errorArriba]}>{error}</Text>}
            <View style={s.filaTitulo}>
              <Text style={s.titulo}>Órdenes por cargar</Text>
              <Pressable
                onPress={refrescar}
                disabled={refrescando}
                style={({ pressed }) => [s.recargar, pressed && { backgroundColor: c.exitoFondo }]}
                accessibilityRole="button"
                accessibilityLabel="Recargar la lista"
              >
                <Icono nombre="recargar" color={c.primario} />
              </Pressable>
            </View>
            {ordenes.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.fichas}>
                {fichas.map((f) => {
                  const activa = filtro === f.filtro;
                  return (
                    <Pressable
                      key={f.filtro}
                      onPress={() => setFiltro(f.filtro)}
                      style={[s.ficha, activa && s.fichaActiva]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: activa }}
                    >
                      <Text style={[s.fichaTexto, activa && s.fichaTextoActiva]}>
                        {f.texto} · {f.n}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </>
        }
        ListEmptyComponent={
          ordenes.length > 0 ? (
            <Text style={s.centroTexto}>No hay órdenes con esta etiqueta.</Text>
          ) : (
            <View style={s.centro}>
              {/* Solo aparecen las asignadas a quien está en sesión; asignarlas es de administración. */}
              <Text style={s.centroTitulo}>No tienes órdenes asignadas</Text>
              <Text style={s.centroTexto}>Desliza hacia abajo para revisar de nuevo.</Text>
            </View>
          )
        }
        ListFooterComponent={
          <View style={s.pie}>
            {faltan > 0 && (
              <Text style={s.centroTexto}>Se muestran {ordenes.length} de {pagina!.total} órdenes.</Text>
            )}
            {actualizada && <Text style={s.centroTexto}>Última actualización: {horaCorta(actualizada)}</Text>}
          </View>
        }
        renderItem={({ item }) => <FilaOrden orden={item} onPress={() => onAbrir(item.codigo)} />}
      />
    </View>
  );
}

function FilaOrden({ orden, onPress }: { orden: OrdenResumen; onPress: () => void }) {
  const { c } = useTema();
  const s = useS();
  const etiqueta = ETIQUETA[estadoDe(orden)];

  return (
    <Pressable style={s.tarjeta} onPress={onPress}>
      <View style={s.fila}>
        <Text style={s.codigo}>{orden.codigo}</Text>
        <EtiquetaEstado texto={etiqueta.texto} tono={etiqueta.tono} />
      </View>

      <View style={s.marcas}>
        {orden.vehiculoCarga && (
          <View style={s.camion}>
            <Icono nombre="camion" color={c.tintaSuave} tamano={16} />
            <Text style={s.camionTexto}>{orden.vehiculoCarga.patente}</Text>
          </View>
        )}
        {orden.ordenOrigenCodigo && (
          <View style={s.reposicion}>
            <Text style={s.reposicionTexto}>Reposición de {orden.ordenOrigenCodigo}</Text>
          </View>
        )}
      </View>

      <BarraAvance avance={orden.avance} />

      <BotonPrincipal texto="Continuar carga →" onPress={onPress} estilo={s.continuar} />
    </Pressable>
  );
}

const useS = crearEstilos((c) => ({
  banda: { flexDirection: 'row', gap: 10, backgroundColor: c.encabezado, paddingHorizontal: 20, paddingBottom: 20 },
  lista: { padding: 20, flexGrow: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, paddingVertical: 40 },
  centroTitulo: { fontSize: 17, fontWeight: '700', color: c.tinta, marginBottom: 10, textAlign: 'center' },
  centroTexto: { fontSize: 13, color: c.tintaSuave, textAlign: 'center', lineHeight: 20, marginTop: 4 },
  error: { color: c.errorTexto, fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 19 },
  errorArriba: { marginBottom: 12, backgroundColor: c.errorFondo, borderRadius: 10, padding: 10, overflow: 'hidden' },
  botonCentro: { marginTop: 20 },
  filaTitulo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titulo: { fontSize: 18, fontWeight: '700', color: c.tinta },
  recargar: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  fichas: { gap: 8, paddingVertical: 10 },
  ficha: {
    minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: c.borde,
    backgroundColor: c.superficie, justifyContent: 'center',
  },
  fichaActiva: { backgroundColor: c.encabezado, borderColor: c.encabezado },
  fichaTexto: { fontSize: 13, fontWeight: '600', color: c.tinta },
  fichaTextoActiva: { color: c.sobreOscuro },
  tarjeta: {
    backgroundColor: c.superficie, borderRadius: 14, borderWidth: 1, borderColor: c.borde,
    padding: 16, marginTop: 12,
  },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  codigo: { fontSize: 20, fontWeight: '700', color: c.tinta, flexShrink: 1 },
  marcas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 8 },
  camion: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  camionTexto: { fontSize: 14, fontWeight: '600', color: c.tinta },
  reposicion: { backgroundColor: c.reposicionFondo, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  reposicionTexto: { fontSize: 12, fontWeight: '700', color: c.reposicionTexto },
  continuar: { marginTop: 14 },
  pie: { paddingTop: 16, gap: 2 },
}));
