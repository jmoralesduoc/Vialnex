import { ReactNode, useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { ErrorApi, mensajeDeError } from './api';
import { avisar } from './dialogo';
import DireccionNavegable from './DireccionNavegable';
import { motivos } from './motivos';
import { iniciarRuta, miRuta, ordenarRuta, Parada, Ruta, terminarRuta } from './rutas';
import { BotonPrincipal, BotonSecundario, EtiquetaEstado, Insignia, Tarjeta } from './componentes/Basicos';
import SinFichaConductor from './componentes/SinFichaConductor';
import { estadoLegible, fechaLarga } from './formato';
import { crearEstilos, useTema } from './tema/tema';

// «2026-10-23» → «viernes 23 de octubre». Es una fecha, no un instante: se arma con la hora local
// (interpretada como UTC, en Chile se vería como el 22).
function fechaConDia(fecha: string) {
  const [a, m, d] = fecha.split('-').map(Number);
  if (!a || !m || !d) return fecha;
  return fechaLarga(new Date(a, m - 1, d));
}

// «09:00:00» → «09:00».
const hora = (h: string | null) => (h ? h.slice(0, 5) : null);

// La franja viene de la API (deducida de la ventana que pidió el cliente); acá solo se pinta.
// AM ámbar, PM azul, libre sin etiqueta. Un valor desconocido se muestra tal cual, en gris.
function EtiquetaFranja({ franja }: { franja: string }) {
  if (franja === 'libre') return null;
  return (
    <View accessibilityLabel={`Franja ${franja}`}>
      <EtiquetaEstado texto={franja} tono={franja === 'AM' ? 'aviso' : franja === 'PM' ? 'info' : 'neutro'} />
    </View>
  );
}

// La ruta del día. Planificada: primero la confirmación del camión que trae la ruta (no se elige),
// y debajo el recorrido, que el conductor puede reordenar dentro de lo que permiten las franjas.
export default function PantallaRuta({
  onAbrirParada,
  onVerCerradas,
  correo,
  encabezado,
}: {
  // editable: la ruta está en curso y la parada sin resolver. Si no, se abre solo para consulta.
  onAbrirParada: (id: number, editable: boolean, resuelta: boolean) => void;
  // El reporte de las rutas ya cerradas.
  onVerCerradas: () => void;
  // La cuenta de la sesión: se muestra si falta la ficha de conductor, para que se la pidan a administración.
  correo: string;
  // La franja oscura la arma App (logo, menú del usuario); acá se le da el título cuando hay ruta.
  encabezado: (titulo?: string, contexto?: string) => ReactNode;
}) {
  const [ruta, setRuta] = useState<Ruta | null>(null);
  // SIN_RUTA: todavía no le asignaron ruta. A primera hora es lo normal, no un error.
  const [sinRuta, setSinRuta] = useState('');
  // Código de la ruta que se acaba de cerrar: la pantalla sin ruta lo dice en vez de «no tienes ruta».
  const [recienCerrada, setRecienCerrada] = useState('');
  // SIN_PERSONAL: la cuenta no tiene ficha de conductor activa. Tampoco es un error del teléfono.
  const [sinFicha, setSinFicha] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  // Iniciando o terminando la ruta.
  const [ocupado, setOcupado] = useState(false);
  // Guardando un cambio de orden: mientras tanto no se mueve nada más.
  const [ordenando, setOrdenando] = useState(false);
  const { c } = useTema();
  const s = useS();

  const cargar = useCallback(async () => {
    setError('');
    try {
      setRuta(await miRuta());
      setSinRuta('');
      setSinFicha(false);
    } catch (e) {
      setSinFicha(false);
      if (e instanceof ErrorApi && e.codigo === 'SIN_RUTA') {
        setRuta(null);
        setSinRuta(e.message);
      } else if (e instanceof ErrorApi && e.codigo === 'SIN_PERSONAL') {
        setRuta(null);
        setSinRuta('');
        setSinFicha(true);
      } else {
        setError(mensajeDeError(e));
      }
    }
  }, []);

  useEffect(() => {
    cargar().finally(() => setCargando(false));
    // Los motivos se piden una vez al entrar y quedan guardados. Si falla, el selector los vuelve a pedir.
    motivos().catch(() => {});
  }, [cargar]);

  const refrescar = () => {
    setRefrescando(true);
    cargar().finally(() => setRefrescando(false));
  };

  const reintentar = () => {
    setCargando(true);
    cargar().finally(() => setCargando(false));
  };

  // Títulos por codigo; el mensaje siempre es el de la API.
  const tituloDe = (codigo: string | undefined, porDefecto: string) =>
    codigo === 'PARADAS_PENDIENTES' ? 'Quedan paradas por entregar'
    : codigo === 'RUTA_TERMINADA' ? 'La ruta ya se cerró'
    : codigo === 'RUTA_NO_INICIADA' ? 'La ruta no está iniciada'
    : codigo === 'NO_ES_SU_RUTA' ? 'Esta ruta no es tuya'
    : codigo === 'SIN_PERMISO' ? 'Cierre desde despacho'
    : codigo === 'FRANJA_INVALIDA' ? 'Ese orden no respeta las franjas'
    : codigo === 'PARADA_RESUELTA' ? 'Esa parada ya está resuelta'
    : porDefecto;

  // Manda el servidor. Después de un error se recarga: el teléfono pudo tener una vista vieja.
  const ejecutar = async (accion: (id: number) => Promise<void>, tituloError: string) => {
    if (!ruta || ocupado || ordenando) return;
    setOcupado(true);
    try {
      await accion(ruta.id);
    } catch (e) {
      const codigo = e instanceof ErrorApi ? e.codigo : undefined;
      // SIN_PERSONAL no se avisa: al recargar aparece la pantalla que explica qué hacer.
      if (codigo !== 'SIN_PERSONAL') avisar(tituloDe(codigo, tituloError), mensajeDeError(e));
      await cargar();
    } finally {
      setOcupado(false);
    }
  };

  // La pantalla de confirmación ya muestra el camión en grande: «Iniciar ruta» va directo, sin
  // un segundo diálogo. Lo que pasa al iniciar se dice en la misma pantalla, sobre el botón.
  const iniciar = () =>
    ejecutar(async (id) => {
      setRuta(await iniciarRuta(id));
    }, 'No se pudo iniciar la ruta');

  // Cerrada, la ruta deja de ser «la mía»: llega la siguiente asignada, o ninguna.
  const terminar = () =>
    ejecutar(async (id) => {
      const codigo = ruta?.codigo ?? '';
      const { siguiente, mensaje } = await terminarRuta(id);
      setRecienCerrada(codigo);
      if (siguiente) {
        setRuta(siguiente);
        setSinRuta('');
        avisar('Ruta cerrada', `La ruta ${codigo} quedó cerrada. Ya tienes cargada tu siguiente ruta, ${siguiente.codigo}.`);
      } else {
        setRuta(null);
        setSinRuta(mensaje ?? 'No tienes otra ruta asignada.');
      }
    }, 'No se pudo terminar la ruta');

  const pedirTermino = () =>
    avisar('Terminar ruta', 'La ruta se cierra. Las entregas ya registradas no se pueden modificar desde la app.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Terminar ruta', onPress: terminar },
    ]);

  // Guarda el orden en la API apenas se mueve (si se apaga la pantalla, quedó guardado).
  // Se muestra el cambio al tiro; si la API lo rechaza, la lista vuelve a como estaba.
  const guardarOrden = async (cuerpo: { paradas: number[] } | { sugerir: true }, optimista?: Parada[]) => {
    if (!ruta || ordenando || ocupado) return;
    const previa = ruta;
    if (optimista) setRuta({ ...ruta, paradas: optimista });
    setOrdenando(true);
    try {
      // La API devuelve solo las paradas renumeradas: el resto de la ruta no cambia al reordenar.
      const paradas = await ordenarRuta(ruta.id, cuerpo);
      setRuta({ ...previa, paradas });
    } catch (e) {
      setRuta(previa);
      const codigo = e instanceof ErrorApi ? e.codigo : undefined;
      // FRANJA_INVALIDA nombra las dos paradas: se muestra tal cual. SIN_PERSONAL lo explica la pantalla al recargar.
      if (codigo !== 'SIN_PERSONAL') avisar(tituloDe(codigo, 'No se pudo guardar el orden'), mensajeDeError(e));
      // Una parada resuelta, la ruta cerrada o reasignada: la vista del teléfono quedó vieja.
      if (codigo === 'PARADA_RESUELTA' || codigo === 'RUTA_TERMINADA' || codigo === 'NO_ES_SU_RUTA' || codigo === 'SIN_PERSONAL') {
        await cargar();
      }
    } finally {
      setOrdenando(false);
    }
  };

  // Mueve una parada un lugar. Solo se intercambian dos paradas sin resolver: las resueltas no se
  // mueven ni se saltan, así que su lugar en el recorrido no cambia nunca.
  const mover = (indice: number, direccion: -1 | 1) => {
    if (!ruta) return;
    const otra = indice + direccion;
    const lista = ruta.paradas;
    if (otra < 0 || otra >= lista.length) return;
    const a = lista[indice], b = lista[otra];
    if (a.resuelta || b.resuelta) return;

    // Comodidad del teléfono (la regla la hace cumplir la API): una PM no queda antes de una AM.
    const sube = direccion === -1 ? a : b;
    const baja = direccion === -1 ? b : a;
    if (sube.franja === 'PM' && baja.franja === 'AM') {
      avisar(
        'Ese orden no respeta las franjas',
        `«${sube.cliente}» es de la tarde (PM) y no puede quedar antes de «${baja.cliente}», ` +
          'que tiene que entregarse en la mañana (AM).'
      );
      return;
    }

    const nueva = [...lista];
    nueva[indice] = b;
    nueva[otra] = a;
    guardarOrden({ paradas: nueva.map((p) => p.id) }, nueva);
  };

  const agrupar = () => guardarOrden({ sugerir: true });

  if (cargando) {
    return (
      <>
        {encabezado()}
        <View style={s.centro}>
          <ActivityIndicator color={c.primario} size="large" />
        </View>
      </>
    );
  }

  // Antes que «sin ruta»: sin ficha, la API ni siquiera puede saber si hay una ruta.
  if (sinFicha && !ruta) {
    return (
      <>
        {encabezado()}
        <View style={s.centro}>
          <SinFichaConductor correo={correo} onReintentar={reintentar} />
        </View>
      </>
    );
  }

  if (sinRuta && !ruta) {
    // Es lo normal a primera hora, no un error: nada en rojo.
    return (
      <>
        {encabezado()}
        <View style={s.centro}>
          <Tarjeta estilo={s.sinRuta}>
            <Insignia icono={recienCerrada ? 'visto' : 'camion'} />
            <Text style={s.centroTitulo}>
              {recienCerrada ? `Ruta ${recienCerrada} cerrada` : 'Hoy no tienes ruta asignada'}
            </Text>
            {/* El mensaje de la API, tal cual. */}
            <Text style={s.centroTexto}>{sinRuta}</Text>
            <BotonSecundario texto="Volver a consultar" onPress={reintentar} estilo={s.boton} />
            <BotonSecundario texto="Ver rutas cerradas" onPress={onVerCerradas} />
          </Tarjeta>
        </View>
      </>
    );
  }

  if (!ruta) {
    return (
      <>
        {encabezado()}
        <View style={s.centro}>
          <Text style={s.centroTitulo}>No se pudo cargar la ruta</Text>
          <Text style={s.error}>{error}</Text>
          <BotonPrincipal texto="Reintentar" onPress={reintentar} estilo={s.boton} />
        </View>
      </>
    );
  }

  const resueltas = ruta.paradas.filter((p) => p.resuelta).length;
  const pendientes = ruta.paradas.length - resueltas;
  const planificada = ruta.estado === 'planificada';
  // La base la llama «cerrada»; «terminada» queda por si alguna respuesta vieja la trae así.
  const cerrada = ruta.estado === 'cerrada' || ruta.estado === 'terminada';
  // Se reordena antes de salir y en ruta. Terminada o en un estado desconocido, no.
  const reordenable = planificada || ruta.estado === 'en_ruta';
  const ordenes = new Set(ruta.paradas.map((p) => p.orden)).size;
  const marcaModelo = [ruta.vehiculo.marca, ruta.vehiculo.modelo].filter(Boolean).join(' ');
  const entregas = (n: number) => `${n} ${n === 1 ? 'entrega' : 'entregas'}`;
  // Las resueltas arriba, fijas. Solo cambia dónde se dibujan: el número y las flechas siguen
  // usando la posición real en el recorrido (`indice`), que es lo que se manda a la API.
  const conIndice = ruta.paradas.map((parada, indice) => ({ parada, indice }));
  const enPantalla = [...conIndice.filter((x) => x.parada.resuelta), ...conIndice.filter((x) => !x.parada.resuelta)];

  // Pie: en ruta, «Terminar»; terminada, solo lectura. Planificada no tiene pie: su botón está en
  // la confirmación. Un estado desconocido no ofrece acciones.
  let pie: React.ReactNode = null;
  if (ruta.estado === 'en_ruta') {
    const listo = pendientes === 0;
    pie = (
      <>
        {!listo && (
          <Text style={s.pieTexto}>
            {pendientes === 1 ? 'Queda 1 parada' : `Quedan ${pendientes} paradas`} por resolver antes de terminar.
          </Text>
        )}
        <BotonPrincipal
          texto="Terminar ruta"
          onPress={pedirTermino}
          deshabilitado={ordenando || !listo}
          cargando={ocupado}
        />
      </>
    );
  } else if (cerrada) {
    pie = <Text style={s.pieTexto}>Ruta cerrada. Se muestra lo que se registró.</Text>;
  }

  const confirmacion = (
    // Lo primero que ve el conductor: el camión que trae la ruta, para compararlo con el que tiene al lado.
    <Tarjeta estilo={s.confirmacion}>
      <Text style={s.confTitulo}>Tienes asignado el camión</Text>
      <Text style={s.confPatente} accessibilityLabel={`Patente ${ruta.vehiculo.patente.split('').join(' ')}`}>
        {ruta.vehiculo.patente}
      </Text>
      {!!marcaModelo && <Text style={s.confMarca}>{marcaModelo}</Text>}
      <Text style={s.confRuta}>
        Ruta {ruta.codigo} · {fechaConDia(ruta.fecha)}
      </Text>
      <Text style={s.confRuta}>
        {entregas(ruta.paradas.length)} · {ruta.bultos} {ruta.bultos === 1 ? 'bulto' : 'bultos'} a bordo
      </Text>
      <Text style={s.confAviso}>
        Al iniciar, el camión queda marcado como salido y {ordenes === 1 ? 'la orden pasa' : `las ${ordenes} órdenes pasan`} a
        estado en ruta.
      </Text>
      <BotonPrincipal
        texto="Iniciar ruta"
        onPress={iniciar}
        deshabilitado={ordenando}
        cargando={ocupado}
        estilo={s.botonIniciar}
      />
      {/* Texto y no botón: la app no puede hacer nada con eso; se arregla en la planificación. */}
      <Text style={s.confPie}>¿No es este camión? Avisa a despacho</Text>
    </Tarjeta>
  );

  return (
    <View style={{ flex: 1 }}>
      {encabezado(`Ruta ${ruta.codigo}`, fechaConDia(ruta.fecha))}
      <FlatList
        data={enPantalla}
        keyExtractor={(x) => String(x.parada.id)}
        contentContainerStyle={s.lista}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} colors={[c.primario]} tintColor={c.primario} />}
        ListHeaderComponent={
          <View>
            {!!error && <Text style={[s.error, { marginBottom: 10 }]}>{error}</Text>}
            {planificada ? (
              confirmacion
            ) : (
              <View style={s.resumen}>
                <View style={s.fila}>
                  <Text style={s.patente}>Camión {ruta.vehiculo.patente}</Text>
                  <EtiquetaEstado texto={estadoLegible(ruta.estado)} tono="info" />
                </View>
                <Text style={s.detalle}>
                  {resueltas} de {ruta.paradas.length} {ruta.paradas.length === 1 ? 'parada resuelta' : 'paradas resueltas'}
                </Text>
              </View>
            )}

            <View style={s.filaRecorrido}>
              <Text style={s.recorridoTitulo}>Recorrido · {entregas(ruta.paradas.length)}</Text>
              {ordenando && <ActivityIndicator color={c.primario} />}
            </View>
            {reordenable && pendientes > 1 && (
              <View style={s.agrupar}>
                <BotonSecundario texto="Agrupar por comuna" onPress={agrupar} deshabilitado={ordenando || ocupado} />
                {/* Decir qué es y qué no es: no hay coordenadas, así que no hay ruta más corta. */}
                <Text style={s.agruparNota}>Junta las entregas de la misma comuna. No calcula la ruta más corta.</Text>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={<Text style={s.vacio}>Esta ruta no tiene paradas.</Text>}
        renderItem={({ item: { parada: item, indice: index } }) => {
          const lista = ruta.paradas;
          const puedeSubir = reordenable && !item.resuelta && index > 0 && !lista[index - 1].resuelta;
          const puedeBajar = reordenable && !item.resuelta && index < lista.length - 1 && !lista[index + 1].resuelta;
          return (
            <FilaParada
              parada={item}
              numero={index + 1}
              // Antes de iniciar no se entrega nada; con un estado desconocido no se ofrece acción.
              onPress={
                ruta.estado === 'en_ruta' || cerrada
                  ? () => onAbrirParada(item.id, ruta.estado === 'en_ruta' && !item.resuelta, item.resuelta)
                  : undefined
              }
              // Las resueltas van fijas y sin flechas.
              flechas={reordenable && !item.resuelta}
              onSubir={puedeSubir ? () => mover(index, -1) : undefined}
              onBajar={puedeBajar ? () => mover(index, 1) : undefined}
              bloqueado={ordenando || ocupado}
            />
          );
        }}
      />
      {pie && <View style={s.pie}>{pie}</View>}
    </View>
  );
}

function FilaParada({
  parada, numero, onPress, flechas, onSubir, onBajar, bloqueado,
}: {
  parada: Parada;
  numero: number;
  onPress?: () => void;
  flechas: boolean;
  onSubir?: () => void;
  onBajar?: () => void;
  bloqueado: boolean;
}) {
  const s = useS();
  // Resuelta: entregada (verde) o fallida (rojo). Si no, pendiente.
  const estado = !parada.resuelta ? 'Pendiente' : parada.entregada ? 'Entregada' : 'No entregada';
  const tono = !parada.resuelta ? 'aviso' : parada.entregada ? 'exito' : 'error';
  const desde = hora(parada.ventanaDesde), hasta = hora(parada.ventanaHasta);
  const ventana = desde && hasta ? `${desde}–${hasta}` : desde ? `desde ${desde}` : hasta ? `hasta ${hasta}` : null;
  const subCliente = [ventana, parada.telefono].filter(Boolean).join(' · ');

  return (
    <View style={[s.tarjeta, parada.resuelta && s.tarjetaResuelta]}>
      <Pressable onPress={onPress} disabled={!onPress} style={[s.cuerpoFila, !onPress && s.inactiva]}>
        <View style={[s.secuencia, parada.resuelta && s.secuenciaResuelta]}>
          <Text style={[s.secuenciaTexto, parada.resuelta && s.secuenciaTextoResuelta]}>{numero}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={s.fila}>
            <View style={s.filaCliente}>
              <Text style={s.cliente} numberOfLines={1}>{parada.cliente}</Text>
              <EtiquetaFranja franja={parada.franja} />
            </View>
            <EtiquetaEstado texto={estado} tono={tono} />
          </View>
          {!!subCliente && <Text style={s.detalle}>{subCliente}</Text>}
          {/* Navegable aunque la parada no se pueda abrir todavía: llegar sirve en cualquier estado. */}
          <DireccionNavegable direccion={parada.direccion} comuna={parada.comuna} />
          <Text style={s.detalle}>
            {parada.guia} · {parada.orden} · {parada.bultos} {parada.bultos === 1 ? 'bulto' : 'bultos'}
          </Text>
        </View>
      </Pressable>

      {/* ↑ ↓ y no arrastrar: con guantes, dentro del camión, un toque es más seguro que un arrastre. */}
      {flechas && (
        <View style={s.flechas}>
          <Pressable
            onPress={onSubir}
            disabled={!onSubir || bloqueado}
            style={[s.flecha, (!onSubir || bloqueado) && s.flechaInactiva]}
            accessibilityRole="button"
            accessibilityLabel={`Subir ${parada.cliente}`}
          >
            <Text style={s.flechaTexto}>▲</Text>
          </Pressable>
          <Pressable
            onPress={onBajar}
            disabled={!onBajar || bloqueado}
            style={[s.flecha, (!onBajar || bloqueado) && s.flechaInactiva]}
            accessibilityRole="button"
            accessibilityLabel={`Bajar ${parada.cliente}`}
          >
            <Text style={s.flechaTexto}>▼</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const useS = crearEstilos((c) => ({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, paddingVertical: 40 },
  centroTitulo: { fontSize: 17, fontWeight: '700', color: c.tinta, marginBottom: 10, textAlign: 'center' },
  centroTexto: { fontSize: 13, color: c.tintaSuave, textAlign: 'center', lineHeight: 20 },
  sinRuta: { alignSelf: 'stretch', alignItems: 'center', gap: 10, paddingVertical: 24 },
  error: { color: c.errorTexto, fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 19 },
  boton: { marginTop: 10 },
  lista: { padding: 20 },
  confirmacion: { alignItems: 'center', marginBottom: 18 },
  confTitulo: { fontSize: 15, color: c.tintaSuave, fontWeight: '600' },
  // Lo más grande de la pantalla: se compara de un vistazo con la patente del camión.
  confPatente: { fontSize: 52, fontWeight: '800', color: c.tinta, letterSpacing: 2, marginTop: 8 },
  confMarca: { fontSize: 16, color: c.tinta, marginTop: 2 },
  confRuta: { fontSize: 14, color: c.tintaSuave, marginTop: 6, textAlign: 'center' },
  confAviso: { fontSize: 12, color: c.tintaSuave, marginTop: 14, textAlign: 'center', lineHeight: 18 },
  botonIniciar: { minHeight: 56, marginTop: 12 },
  confPie: { fontSize: 13, color: c.tintaSuave, marginTop: 14 },
  pie: { borderTopWidth: 1, borderTopColor: c.borde, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 10, backgroundColor: c.superficie },
  pieTexto: { fontSize: 12, color: c.tintaSuave, textAlign: 'center' },
  vacio: { textAlign: 'center', color: c.tintaSuave, fontSize: 13, marginTop: 30 },
  resumen: { marginBottom: 14 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  patente: { fontSize: 18, fontWeight: '700', color: c.tinta },
  detalle: { fontSize: 12, color: c.tintaSuave, marginTop: 4 },
  filaRecorrido: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  recorridoTitulo: { fontSize: 12, fontWeight: '700', color: c.tintaSuave, textTransform: 'uppercase', letterSpacing: 0.5 },
  agrupar: { marginBottom: 12, gap: 4 },
  agruparNota: { fontSize: 12, color: c.tintaSuave, textAlign: 'center' },
  tarjeta: {
    flexDirection: 'row', borderWidth: 1, borderColor: c.borde, borderRadius: 14, marginBottom: 12,
    backgroundColor: c.superficie, overflow: 'hidden',
  },
  tarjetaResuelta: { backgroundColor: c.fondo },
  cuerpoFila: { flex: 1, flexDirection: 'row', gap: 12, padding: 14 },
  // Ruta sin iniciar: la lista se ve, pero las paradas no se abren todavía.
  inactiva: { opacity: 0.85 },
  secuencia: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: c.primario, alignItems: 'center', justifyContent: 'center' },
  secuenciaResuelta: { backgroundColor: c.primario },
  secuenciaTexto: { fontSize: 14, fontWeight: '700', color: c.primario },
  secuenciaTextoResuelta: { color: c.sobreOscuro },
  filaCliente: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  cliente: { fontSize: 15, fontWeight: '700', color: c.tinta, flexShrink: 1 },
  flechas: { borderLeftWidth: 1, borderLeftColor: c.borde, justifyContent: 'space-evenly' },
  // 52 px: se usa con guantes.
  flecha: { width: 52, flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  flechaInactiva: { opacity: 0.25 },
  flechaTexto: { fontSize: 20, color: c.primario },
}));
