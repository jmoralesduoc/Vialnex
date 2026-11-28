import { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, Pressable, ActivityIndicator, RefreshControl, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CodigoError, ErrorApi, mensajeDeError, TEXTO_TIEMPO_AGOTADO, urlArchivo } from './api';
import { subirArchivo } from './archivos';
import { borrarBorrador, Evidencia, guardarBorrador, leerBorrador, VERSION_BORRADOR } from './borradores';
import { avisar } from './dialogo';
import DireccionNavegable from './DireccionNavegable';
import Firma from './Firma';
import { prepararFoto, SinPermiso } from './fotos';
import { Motivo, motivos, olvidarMotivos } from './motivos';
import { BultoParada, CuerpoEntrega, DetalleParada, detalleParada, registrarEntrega } from './paradas';
import { miRuta } from './rutas';
import SelectorMotivo from './SelectorMotivo';
import { BotonPrincipal, BotonSecundario, Campo, EtiquetaEstado, Tarjeta } from './componentes/Basicos';
import Encabezado from './componentes/Encabezado';
import SinFichaConductor from './componentes/SinFichaConductor';
import { crearEstilos, useTema } from './tema/tema';

// Qué pasa con cada bulto en esta parada. Ninguno se supone: un bulto que no está en `resultados`
// está sin responder, y mientras quede alguno no se puede confirmar. Si arrancaran entregados, confirmar
// sin mirar registraría como recibido lo que se quedó en el camión, y eso se descubre con el reclamo.
// Un bulto devuelto siempre tiene motivo, y uno entregado nunca: volver a «entregada» descarta el
// motivo (si no, MOTIVO_INVALIDO).
// heredado: el motivo vino de «No se entregó nada». Si después se entrega algún bulto, ese motivo
// puede dejar de ser cierto («Domicilio cerrado» con un bulto entregado), y termina escrito en la
// orden de reposición: se destaca hasta que el conductor lo confirme o lo cambie.
type Resultado = { resultado: 'entregada' } | { resultado: 'devuelta'; motivoId: number; heredado?: boolean };

// Un bulto en el cuerpo de la entrega parcial.
type RespuestaBulto = NonNullable<Extract<CuerpoEntrega, { resultado: 'entregada' }>['bultos']>[number];

// Una evidencia mientras la pantalla está abierta. subiendo y error no se guardan en el borrador.
type EvidenciaEnPantalla = Evidencia & { subiendo?: boolean; error?: string };

// Para qué se abrió el selector de motivos.
type PideMotivo = { para: 'bulto'; posicionId: number } | { para: 'parada' };

export default function PantallaParada({
  id,
  editable,
  resuelta = false,
  volver,
}: {
  id: number;
  // false: la ruta no está en curso o la parada ya está resuelta. Solo lectura: una entrega no se corrige.
  editable: boolean;
  // Si la parada ya está resuelta en la ruta (entregada o fallida). El detalle solo trae `entregada`.
  resuelta?: boolean;
  volver: () => void;
}) {
  const [parada, setParada] = useState<DetalleParada | null>(null);
  const [resultados, setResultados] = useState<Record<number, Resultado>>({});
  const [error, setError] = useState('');
  const [codigoError, setCodigoError] = useState<CodigoError | undefined>();
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  // Solo cuando vuelven todos (parada fallida): el motivo de la parada completa.
  const [motivoParadaId, setMotivoParadaId] = useState<number | null>(null);
  const [pideMotivo, setPideMotivo] = useState<PideMotivo | null>(null);
  // Foto (siempre) y firma (solo si se entrega algo). Se suben antes de registrar la entrega.
  const [foto, setFoto] = useState<EvidenciaEnPantalla | undefined>();
  const [firma, setFirma] = useState<EvidenciaEnPantalla | undefined>();
  const [firmando, setFirmando] = useState(false);
  const [borradorLeido, setBorradorLeido] = useState(false);
  // Había un borrador de la versión anterior y se descartó: se avisa en una línea.
  const [borradorDescartado, setBorradorDescartado] = useState(false);
  const [observacion, setObservacion] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Para mostrar el nombre del motivo elegido. Ya vienen guardados desde que se abrió la ruta.
  const [listaMotivos, setListaMotivos] = useState<Motivo[]>([]);
  const insets = useSafeAreaInsets();
  const { c } = useTema();
  const s = useS();

  useEffect(() => {
    motivos().then(setListaMotivos).catch(() => {});
  }, []);

  // Con la lista cargada, un id que no está es un motivo que ya no existe (MOTIVO_INVALIDO): se dice.
  const nombreMotivo = (id: number | null) =>
    listaMotivos.find((m) => m.id === id)?.nombre ??
    (listaMotivos.length ? 'ya no existe, elige otro' : '');

  const marcarEntregado = (posicionId: number) => {
    setResultados((prev) => ({ ...prev, [posicionId]: { resultado: 'entregada' } }));
    // Si se entrega algo la parada deja de ser fallida: su motivo ya no corresponde.
    setMotivoParadaId(null);
  };

  const elegirMotivo = (m: Motivo) => {
    const pide = pideMotivo;
    setPideMotivo(null);
    if (!pide || !parada) return;
    // Si la lista no había llegado al abrir la parada, el selector la consiguió: anotar el nombre.
    setListaMotivos((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));

    if (pide.para === 'parada') {
      // «No se entregó nada»: vuelven todos con ese motivo. Si después se entrega uno,
      // los demás conservan el motivo como motivo propio de cada bulto.
      setMotivoParadaId(m.id);
      const r: Record<number, Resultado> = {};
      for (const b of parada.bultos) r[b.posicion_id] = { resultado: 'devuelta', motivoId: m.id, heredado: true };
      setResultados(r);
      return;
    }

    const nuevos: Record<number, Resultado> = {
      ...resultados,
      [pide.posicionId]: { resultado: 'devuelta', motivoId: m.id },
    };
    setResultados(nuevos);
    // Si con este vuelven todos, la parada pasa a fallida y necesita motivo propio.
    // Si todos volvieron por la misma razón, esa es la de la parada; si no, que el conductor elija.
    // Se mira cada bulto de la parada: uno sin responder no está en `nuevos` y no cuenta como devuelto.
    const devueltos = parada.bultos.map((b) => nuevos[b.posicion_id]);
    if (devueltos.every((x) => x?.resultado === 'devuelta')) {
      const ids = new Set(devueltos.map((x) => (x as { motivoId: number }).motivoId));
      setMotivoParadaId(ids.size === 1 ? m.id : null);
    }
  };

  const cargar = useCallback(async () => {
    setError('');
    try {
      const d = await detalleParada(id);
      setParada(d);
      // Ya tiene entrega o está resuelta: lo que hubiera quedado en el teléfono no sirve.
      if (d.entregada || resuelta) borrarBorrador(id);
      // Lo que ya se marcó (aquí o en el borrador) no se pierde; un bulto nuevo llega sin responder.
      setResultados((prev) => {
        const r: Record<number, Resultado> = {};
        for (const b of d.bultos) if (prev[b.posicion_id]) r[b.posicion_id] = prev[b.posicion_id];
        return r;
      });
    } catch (e) {
      setError(mensajeDeError(e));
      setCodigoError(e instanceof ErrorApi ? e.codigo : undefined);
    }
  }, [id, resuelta]);

  useEffect(() => {
    // Primero lo que quedó guardado de un intento anterior, después el detalle encima.
    (async () => {
      const b = await leerBorrador(id);
      if (b === 'descartado') {
        setBorradorDescartado(true);
      } else if (b) {
        setResultados(b.resultados as Record<number, Resultado>);
        setMotivoParadaId(b.motivoParadaId);
        if (b.foto) setFoto(b.foto);
        if (b.firma) setFirma(b.firma);
        if (b.observacion) setObservacion(b.observacion);
      }
      setBorradorLeido(true);
      await cargar();
      setCargando(false);
    })();
  }, [cargar]);

  // Cada cambio queda guardado: si la señal o la app se caen, se retoma donde quedó.
  useEffect(() => {
    if (!borradorLeido || !editable || !parada || parada.entregada) return;
    // Subida: solo la url. Pendiente: el archivo local, para reintentar.
    const paraGuardar = (e?: EvidenciaEnPantalla): Evidencia | undefined =>
      e?.url ? { url: e.url } : e?.uri ? { uri: e.uri } : undefined;
    guardarBorrador(id, {
      version: VERSION_BORRADOR, resultados, motivoParadaId, observacion, foto: paraGuardar(foto), firma: paraGuardar(firma),
    });
  }, [borradorLeido, editable, parada, resultados, motivoParadaId, observacion, foto, firma]);

  // Se sube apenas se captura, mientras el conductor todavía marca bultos: al confirmar ya están
  // las dos url y el envío es una sola llamada corta. Si falla, queda el archivo local y «Reintentar».
  const subir = async (cual: 'foto' | 'firma', uri: string) => {
    const poner = cual === 'foto' ? setFoto : setFirma;
    poner({ uri, subiendo: true });
    try {
      const url = await subirArchivo(uri, cual === 'foto' ? 'image/jpeg' : 'image/png');
      // Subida: desde ahora manda la url. El archivo local ya no hace falta.
      poner({ url });
    } catch (e) {
      poner({ uri, error: mensajeDeError(e) });
    }
  };

  const tomarFoto = async (camara: boolean) => {
    try {
      const uri = await prepararFoto(camara);
      if (uri) subir('foto', uri);
    } catch (e) {
      if (e instanceof SinPermiso) avisar('Permiso necesario', e.message);
      else avisar('No se pudo preparar la fotografía', mensajeDeError(e));
    }
  };

  const refrescar = () => {
    setRefrescando(true);
    cargar().finally(() => setRefrescando(false));
  };

  const reintentar = () => {
    setCargando(true);
    cargar().finally(() => setCargando(false));
  };

  const cabecera = (titulo: string, sub?: string) => (
    <Encabezado volver={{ texto: 'Ruta', onPress: volver }} titulo={titulo} contexto={sub} />
  );

  if (cargando) {
    return (
      <View style={[s.pantalla, s.centro]}>
        <ActivityIndicator color={c.primario} size="large" />
      </View>
    );
  }

  if (!parada && codigoError === 'SIN_PERSONAL') {
    // Sin ficha de conductor no se puede abrir ninguna parada: la ruta lo explica al recargar.
    return (
      <View style={s.pantalla}>
        {cabecera('Parada')}
        <View style={s.centro}>
          <SinFichaConductor onReintentar={volver} />
        </View>
      </View>
    );
  }

  if (!parada) {
    return (
      <View style={s.pantalla}>
        {cabecera('Parada')}
        <View style={s.centro}>
          <Text style={s.centroTitulo}>No se pudo abrir la parada</Text>
          <Text style={s.error}>{error}</Text>
          {/* NO_ES_SU_RUTA: reintentar no lo cambia; la salida es volver a la ruta. */}
          {codigoError === 'NO_ES_SU_RUTA' ? (
            <BotonPrincipal texto="Volver a la ruta" onPress={volver} estilo={s.boton} />
          ) : (
            <BotonPrincipal texto="Reintentar" onPress={reintentar} estilo={s.boton} />
          )}
        </View>
      </View>
    );
  }

  // Aunque la ruta diga que se puede, si el detalle dice entregada manda el detalle.
  const soloLectura = !editable || resuelta || parada.entregada;
  const totalBultos = parada.bultos.reduce((n, b) => n + b.cantidad_bultos, 0);

  // El modo se deduce de los bultos, no se guarda aparte: así no puede quedar desalineado.
  // Vuelven todos → fallida (motivo de la parada, sin firma). Si no → entregada (firma y motivo por bulto).
  const vuelven = parada.bultos.filter((b) => resultados[b.posicion_id]?.resultado === 'devuelta').length;
  const fallida = parada.bultos.length > 0 && vuelven === parada.bultos.length;
  // Sin responder, en bultos físicos: la misma unidad del resumen y de la respuesta del servidor.
  const sinResponder = parada.bultos.filter((b) => !resultados[b.posicion_id]);
  const bultosSinResponder = sinResponder.reduce((n, b) => n + b.cantidad_bultos, 0);

  // Qué falta para confirmar. El servidor lo rechazaría igual (FALTA_EVIDENCIA, MOTIVO_INVALIDO);
  // acá se dice antes, para que el conductor no lo descubra con el cliente al lado.
  const faltan: string[] = [];
  if (!foto?.url) faltan.push(foto ? 'que termine de subir la foto' : 'la foto');
  if (!fallida && !firma?.url) faltan.push(firma ? 'que termine de subir la firma' : 'la firma');
  if (fallida && motivoParadaId == null) faltan.push('el motivo de la parada');
  const lista = sinResponder.length === 0 && faltan.length === 0;

  // El conductor afirma que se entregó todo lo que le queda por responder, con un toque. No toca lo
  // que ya resolvió, y cualquiera se puede corregir después.
  const entregarTodo = () => {
    setResultados((prev) => {
      const r = { ...prev };
      for (const b of parada.bultos) if (!r[b.posicion_id]) r[b.posicion_id] = { resultado: 'entregada' };
      return r;
    });
    // Se entrega algo: la parada deja de ser fallida y su motivo ya no corresponde.
    setMotivoParadaId(null);
  };

  // El cuerpo se arma del mismo estado que muestra la pantalla: cada bulto con su respuesta.
  const armarCuerpo = (): CuerpoEntrega => {
    const obs = observacion.trim();
    const conObservacion = obs ? { observacion: obs } : {};
    if (fallida) {
      // Sin bultos: el servidor los marca todos devueltos con el motivo de la parada.
      return { resultado: 'fallida', foto_url: foto!.url!, motivo_id: motivoParadaId!, ...conObservacion };
    }
    return {
      resultado: 'entregada',
      foto_url: foto!.url!,
      firma_url: firma!.url!,
      ...conObservacion,
      // La lista solo en la entrega parcial. Un bulto entregado nunca lleva motivo.
      // Sin lista el servidor marca todos entregados: vale porque no se confirma con bultos sin responder
      // (`lista`), así que «todos entregados» es exactamente lo que el conductor marcó.
      ...(vuelven > 0
        ? {
            bultos: parada.bultos.flatMap((b): RespuestaBulto[] => {
              const r = resultados[b.posicion_id];
              if (!r) return [];
              return r.resultado === 'devuelta'
                ? [{ posicion_id: b.posicion_id, resultado: 'devuelta' as const, motivo_id: r.motivoId }]
                : [{ posicion_id: b.posicion_id, resultado: 'entregada' as const }];
            }),
          }
        : {}),
    };
  };

  // Resumen antes de registrar: es la única oportunidad de corregir.
  const pedirConfirmacion = () => {
    if (!lista || enviando) return;
    // En bultos físicos (suma de cantidad_bultos), la misma unidad que responde el servidor:
    // tres cajas son tres cajas aunque sean del mismo producto.
    const bultos = (k: number) => `${k} ${k === 1 ? 'bulto' : 'bultos'}`;
    const devueltos = parada.bultos.filter((b) => resultados[b.posicion_id]?.resultado === 'devuelta');
    const bultosDevueltos = devueltos.reduce((n, b) => n + b.cantidad_bultos, 0);
    let texto: string;
    if (fallida) {
      texto =
        `No se entrega nada. Vuelven ${bultos(totalBultos)} al camión.\n` +
        `Motivo: ${nombreMotivo(motivoParadaId)}\n\nCon foto, sin firma.`;
    } else if (vuelven === 0) {
      texto = `Se entregan ${bultos(totalBultos)}.\n\nCon foto y firma.`;
    } else {
      const lineas = devueltos.map((b) => {
        const r = resultados[b.posicion_id] as { motivoId: number };
        return `• ${b.descripcion} (${bultos(b.cantidad_bultos)}): ${nombreMotivo(r.motivoId)}`;
      });
      texto =
        `Se entregan ${totalBultos - bultosDevueltos} de ${bultos(totalBultos)}.\n` +
        `Vuelven al camión ${bultos(bultosDevueltos)}:\n${lineas.join('\n')}\n\nCon foto y firma.`;
    }
    if (observacion.trim()) texto += `\nObservación: ${observacion.trim()}`;
    texto += '\n\nUna vez registrada, no se puede modificar desde la app.';

    avisar(fallida ? 'Registrar parada fallida' : 'Registrar entrega', texto, [
      { text: 'Revisar', style: 'cancel' },
      { text: fallida ? 'Registrar fallida' : 'Registrar entrega', onPress: enviar },
    ]);
  };

  const enviar = async () => {
    if (enviando) return;
    setEnviando(true);
    try {
      const r = await registrarEntrega(parada.id, armarCuerpo());
      await borrarBorrador(parada.id);

      // Que el conductor sepa que lo que volvió quedó registrado y no se perdió.
      // Los conteos son de esta parada; orden_cerrada, con_observaciones y reposicion_id, de la orden.
      let texto = `En esta parada: ${r.bultos_entregados} entregados · ${r.bultos_devueltos} devueltos`;
      if (r.bultos_devueltos > 0) {
        texto +=
          r.orden_cerrada && r.con_observaciones
            ? `\n\nLo que volvió quedó registrado: se generó la orden de reposición` +
              `${r.reposicion_id ? ` N° ${r.reposicion_id}` : ''} para que administración decida qué hacer con esos bultos.`
            : `\n\nLo que volvió quedó registrado como devuelto en la orden ${r.orden}.`;
      } else if (r.orden_cerrada) {
        texto += `\n\nLa orden ${r.orden} quedó completa.`;
      }
      avisar(fallida ? 'Parada registrada como fallida' : 'Entrega registrada', texto, [
        { text: 'Volver a la ruta', onPress: volver },
      ], { cancelable: false });
    } catch (e) {
      // El mensaje siempre es el de la API; lo que cambia según el codigo es la salida.
      // En los casos que no dicen otra cosa, lo marcado sigue en pantalla y en el borrador.
      const mensaje = mensajeDeError(e);
      const codigo = e instanceof ErrorApi ? e.codigo : undefined;
      const aLaRuta = [{ text: 'Volver a la ruta', onPress: volver }];

      // Timeout: no se sabe si la entrega llegó. Antes de ofrecer reintentar se pregunta al
      // servidor: si ya está, reintentar daría PARADA_YA_ENTREGADA y el conductor nunca vería lo de
      // los bultos devueltos. Se usa `resuelta` de la ruta, que cubre también una parada fallida
      // (el `entregada` del detalle solo dice si fue exitosa).
      if (e instanceof ErrorApi && e.sinRespuesta === 'tiempo') {
        let resuelta: boolean | null = null;
        try {
          const r = await miRuta();
          resuelta = r.paradas.find((p) => p.id === parada.id)?.resuelta ?? null;
        } catch {
          // Tampoco se pudo consultar: queda «no se sabe», abajo.
        }
        if (resuelta === true) {
          await borrarBorrador(parada.id);
          avisar(
            fallida ? 'Parada registrada como fallida' : 'Entrega registrada',
            'La respuesta tardó, pero quedó registrada.' +
              (vuelven > 0
                ? '\n\nLos bultos que vuelven quedaron registrados como devueltos. Si esta era la última ' +
                  'parada de su orden, se generó una orden de reposición con ellos.'
                : ''),
            aLaRuta,
            { cancelable: false }
          );
        } else if (resuelta === false) {
          avisar(
            'La entrega no alcanzó a registrarse',
            'El servidor no la tiene. Lo marcado sigue en pantalla y guardado en el teléfono.',
            [
              { text: 'Más tarde', style: 'cancel' },
              { text: 'Reintentar', onPress: enviar },
            ]
          );
        } else {
          avisar('No se sabe si llegó', `${TEXTO_TIEMPO_AGOTADO} Lo marcado sigue guardado en el teléfono.`);
        }
        return;
      }
      switch (codigo) {
        case 'PARADA_YA_ENTREGADA':
          // Alguien la registró antes (otro intento que sí llegó, o administración). Lo de este
          // teléfono ya no se puede enviar: se descarta y la ruta la muestra entregada.
          await borrarBorrador(parada.id);
          avisar('Parada ya entregada', mensaje, aLaRuta, { cancelable: false });
          break;
        case 'RUTA_NO_INICIADA':
          // Se guarda lo marcado: después de iniciar la ruta, se retoma aquí mismo.
          avisar('La ruta no está iniciada', mensaje, aLaRuta, { cancelable: false });
          break;
        case 'RUTA_TERMINADA':
        case 'NO_ES_SU_RUTA':
          // Aquí ya no se va a poder registrar nada: el borrador no sirve.
          await borrarBorrador(parada.id);
          avisar(codigo === 'RUTA_TERMINADA' ? 'La ruta ya se cerró' : 'Esta ruta no es tuya', mensaje, aLaRuta, {
            cancelable: false,
          });
          break;
        case 'BULTOS_SIN_RESPUESTA':
          // No debería pasar: el botón no deja confirmar con bultos sin responder. Si pasa, algo se
          // desincronizó (un bulto nuevo en el servidor). No se reintenta igual: se recarga, lo marcado
          // se conserva y lo nuevo llega sin responder para que el conductor lo complete.
          console.error('BULTOS_SIN_RESPUESTA: hueco entre la pantalla y la parada', armarCuerpo());
          avisar('Falta responder por algún bulto', mensaje);
          await cargar();
          break;
        case 'SIN_PERSONAL':
          // Le quitaron la ficha de conductor con la parada abierta. Lo marcado queda en el borrador
          // para cuando administración la reactive; la ruta explica qué hacer.
          avisar(
            'Tu cuenta todavía no está habilitada para conducir',
            'La entrega no se registró y lo marcado queda guardado en el teléfono. ' +
              'Falta que administración complete tu ficha de operación. Avísales y vuelve a entrar.',
            aLaRuta,
            { cancelable: false }
          );
          break;
        case 'MOTIVO_INVALIDO':
          // La lista de motivos del teléfono pudo quedar vieja: se pide de nuevo. Un motivo que ya
          // no existe se muestra como tal en su bulto para elegir otro.
          olvidarMotivos();
          motivos().then(setListaMotivos).catch(() => {});
          avisar('Motivo no válido', mensaje);
          break;
        case 'FALTA_EVIDENCIA':
          // La pantalla no deja confirmar sin foto (ni sin firma, si se entrega algo). Si llega,
          // el servidor no reconoce una de las dos: se muestra su mensaje, que dice cuál.
          avisar('Falta evidencia', mensaje);
          break;
        default:
          avisar('No se pudo registrar la entrega', mensaje);
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <View style={s.pantalla}>
      {cabecera(parada.cliente, parada.comuna ? `${parada.direccion}, ${parada.comuna}` : parada.direccion)}

      <FlatList
        data={parada.bultos}
        keyExtractor={(b) => String(b.posicion_id)}
        contentContainerStyle={{ padding: 20, paddingBottom: soloLectura ? insets.bottom + 20 : 20 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} colors={[c.primario]} tintColor={c.primario} />}
        ListHeaderComponent={
          <View style={s.destino}>
            {!!error && <Text style={[s.error, { marginBottom: 10 }]}>{error}</Text>}
            {/* También en solo lectura: volver a una dirección ya entregada puede hacer falta. */}
            <Tarjeta estilo={s.tarjetaDireccion}>
              <Text style={s.etiqueta}>Dirección</Text>
              <DireccionNavegable direccion={parada.direccion} comuna={parada.comuna} grande />
              <Text style={s.detalle}>{parada.guia} · {parada.orden}</Text>
            </Tarjeta>

            {soloLectura && (
              <View style={s.lectura}>
                <Text style={s.lecturaTexto}>
                  {parada.entregada
                    ? 'Entrega registrada. Si hay un error, se corrige desde administración.'
                    : resuelta
                      ? 'Parada registrada como no entregada. Si hay un error, se corrige desde administración.'
                      : 'La ruta no está en curso: esta parada se muestra solo para consulta.'}
                </Text>
              </View>
            )}

            <Text style={[s.etiqueta, { marginTop: 18 }]}>
              {parada.bultos.length} {parada.bultos.length === 1 ? 'producto' : 'productos'} · {totalBultos}{' '}
              {totalBultos === 1 ? 'bulto' : 'bultos'}
            </Text>

            {borradorDescartado && !soloLectura && (
              <Text style={s.descartado}>
                Lo que habías marcado se guardó con una versión anterior y se descartó: responde cada bulto de nuevo.
              </Text>
            )}

            {!soloLectura && sinResponder.length > 0 && (
              <BotonSecundario texto="Entregar todo" icono="visto" onPress={entregarTodo} estilo={s.entregarTodo} />
            )}

            {!soloLectura && fallida && (
              // Vuelven todos: no hay a quién pedirle firma, y el motivo es el de la parada completa.
              <Tarjeta estilo={s.fallida}>
                <Text style={s.fallidaTitulo}>No se entrega nada: la parada queda fallida</Text>
                {motivoParadaId != null ? (
                  <View style={s.filaMotivo}>
                    <Text style={s.fallidaTexto}>Motivo: {nombreMotivo(motivoParadaId)}</Text>
                    <Pressable onPress={() => setPideMotivo({ para: 'parada' })} hitSlop={8} style={s.accion}>
                      <Text style={s.enlace}>Cambiar</Text>
                    </Pressable>
                  </View>
                ) : (
                  <BotonPrincipal texto="Elegir el motivo de la parada" onPress={() => setPideMotivo({ para: 'parada' })} tono="error" />
                )}
              </Tarjeta>
            )}

            {!soloLectura && !fallida && vuelven > 0 && (
              <Text style={s.parcial}>
                {(() => {
                  // En bultos físicos, como el resumen y la respuesta del servidor. Solo lo respondido.
                  const suma = (resultado: 'entregada' | 'devuelta') => parada.bultos
                    .filter((b) => resultados[b.posicion_id]?.resultado === resultado)
                    .reduce((n, b) => n + b.cantidad_bultos, 0);
                  const vuelta = suma('devuelta');
                  return `Se entregan ${suma('entregada')} de ${totalBultos} bultos · ${vuelta} ${vuelta === 1 ? 'vuelve' : 'vuelven'} al camión`;
                })()}
              </Text>
            )}
          </View>
        }
        ListFooterComponent={
          soloLectura || parada.bultos.length === 0 ? undefined : (
            <View>
              {!fallida && (
                <BotonSecundario texto="No se entregó nada" onPress={() => setPideMotivo({ para: 'parada' })} tono="error" estilo={s.nada} />
              )}

              <Text style={[s.etiqueta, { marginTop: 22 }]}>Evidencia</Text>
              {/* La foto va siempre, en los tres casos. */}
              <TarjetaEvidencia
                titulo="Foto de la entrega"
                evidencia={foto}
                vacia={
                  <View style={s.filaBotones}>
                    <BotonSecundario texto="Tomar foto" onPress={() => tomarFoto(true)} estilo={s.mitad} />
                    <BotonSecundario texto="Galería" onPress={() => tomarFoto(false)} estilo={s.mitad} />
                  </View>
                }
                onReintentar={() => foto?.uri && subir('foto', foto.uri)}
                onCambiar={() => tomarFoto(true)}
              />
              {/* La firma solo si se entrega algo: si vuelven todos no hay de quién obtenerla. */}
              {fallida ? (
                <Text style={s.pista}>Sin firma: no se entrega nada en esta parada.</Text>
              ) : (
                <TarjetaEvidencia
                  titulo="Firma de quien recibe"
                  evidencia={firma}
                  vacia={
                    <BotonSecundario texto="Firmar" onPress={() => setFirmando(true)} />
                  }
                  onReintentar={() => firma?.uri && subir('firma', firma.uri)}
                  onCambiar={() => setFirmando(true)}
                />
              )}

              <Text style={[s.etiqueta, { marginTop: 22 }]}>Observación (opcional)</Text>
              <Campo
                value={observacion}
                onChangeText={setObservacion}
                editable={!enviando}
                placeholder="Por ejemplo: recibe Juan Pérez, conserje"
                multiline
                estiloCaja={s.observacion}
                style={s.observacionTexto}
              />
            </View>
          )
        }
        ListEmptyComponent={<Text style={s.vacio}>Esta parada no tiene bultos.</Text>}
        renderItem={({ item }) => {
          // En solo lectura no se muestra un resultado por bulto: el detalle no lo trae y no se supone.
          if (soloLectura) return <FilaBulto bulto={item} />;
          const r = resultados[item.posicion_id];
          return (
            <FilaBulto
              bulto={item}
              editable
              resultado={r}
              // En una parada fallida manda el motivo de la parada: el de cada bulto no se muestra.
              motivo={r?.resultado === 'devuelta' && !fallida ? nombreMotivo(r.motivoId) : undefined}
              heredado={r?.resultado === 'devuelta' && !fallida && !!r.heredado}
              onConfirmarMotivo={() =>
                setResultados((prev) => {
                  const x = prev[item.posicion_id];
                  return x?.resultado === 'devuelta' ? { ...prev, [item.posicion_id]: { ...x, heredado: false } } : prev;
                })
              }
              onVuelve={() => setPideMotivo({ para: 'bulto', posicionId: item.posicion_id })}
              onCambiarMotivo={fallida ? undefined : () => setPideMotivo({ para: 'bulto', posicionId: item.posicion_id })}
              onSeEntrega={() => marcarEntregado(item.posicion_id)}
            />
          );
        }}
      />

      {!soloLectura && parada.bultos.length > 0 && (
        <View style={[s.confirmar, { paddingBottom: insets.bottom + 14 }]}>
          <BotonPrincipal
            texto={fallida ? 'Registrar parada fallida' : 'Confirmar entrega'}
            onPress={pedirConfirmacion}
            deshabilitado={!lista}
            cargando={enviando}
            tono={fallida ? 'error' : 'primario'}
          />
          {sinResponder.length > 0 && (
            <Text style={s.falta}>
              {bultosSinResponder === 1 ? 'Falta 1 bulto por responder' : `Faltan ${bultosSinResponder} bultos por responder`}.
            </Text>
          )}
          {faltan.length > 0 && <Text style={s.falta}>Falta {faltan.join(', ')}.</Text>}
        </View>
      )}

      <SelectorMotivo
        visible={!!pideMotivo}
        titulo={pideMotivo?.para === 'parada' ? '¿Por qué no se entregó?' : '¿Por qué vuelve?'}
        detalle={
          pideMotivo?.para === 'bulto'
            ? parada.bultos.find((b) => b.posicion_id === pideMotivo.posicionId)?.descripcion
            : 'Motivo de la parada completa'
        }
        actualId={
          pideMotivo?.para === 'parada'
            ? motivoParadaId ?? undefined
            : pideMotivo
              ? (resultados[pideMotivo.posicionId] as { motivoId?: number } | undefined)?.motivoId
              : undefined
        }
        onElegir={elegirMotivo}
        onCerrar={() => setPideMotivo(null)}
      />

      <Firma
        visible={firmando}
        onLista={(uri) => {
          setFirmando(false);
          subir('firma', uri);
        }}
        onCerrar={() => setFirmando(false)}
      />
    </View>
  );
}

// Una evidencia: vacía, subiendo, subida, o con error y «Reintentar» sin perder el archivo local.
function TarjetaEvidencia({
  titulo, evidencia, vacia, onReintentar, onCambiar,
}: {
  titulo: string;
  evidencia?: EvidenciaEnPantalla;
  vacia: React.ReactNode;
  onReintentar: () => void;
  onCambiar: () => void;
}) {
  const pendiente = evidencia && !evidencia.url && !evidencia.subiendo;
  const { c } = useTema();
  const s = useS();
  return (
    <View style={[s.evidencia, pendiente && s.evidenciaError]}>
      <Text style={s.evidenciaTitulo}>{titulo}</Text>
      {!evidencia ? (
        vacia
      ) : (
        <View style={s.filaEvidencia}>
          {/* Subida: desde el servidor (ese GET no pide token). Pendiente: el archivo local. */}
          <Image
            source={{ uri: evidencia.url ? urlArchivo(evidencia.url) : evidencia.uri }}
            style={s.miniatura}
            resizeMode="contain"
          />
          <View style={{ flex: 1, gap: 6 }}>
            {evidencia.subiendo && (
              <View style={s.filaBotones}>
                <ActivityIndicator color={c.primario} />
                <Text style={s.estadoEvidencia}>Subiendo…</Text>
              </View>
            )}
            {!!evidencia.url && <Text style={[s.estadoEvidencia, { color: c.exitoTexto }]}>Subida</Text>}
            {pendiente && (
              <>
                <Text style={[s.estadoEvidencia, { color: c.errorTexto }]}>
                  {evidencia.error ?? 'Todavía no se subió.'}
                </Text>
                <BotonPrincipal texto="Reintentar" onPress={onReintentar} tono="error" />
              </>
            )}
            {!evidencia.subiendo && (
              <Pressable onPress={onCambiar} hitSlop={6} style={s.accionIzquierda}>
                <Text style={s.enlace}>Cambiar</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

function FilaBulto({
  bulto, editable = false, resultado, motivo, heredado, onConfirmarMotivo, onVuelve, onCambiarMotivo, onSeEntrega,
}: {
  bulto: BultoParada;
  // false: solo lectura, sin acciones ni resultado (el detalle no lo trae y no se supone).
  editable?: boolean;
  // Sin resultado y editable: sin responder.
  resultado?: Resultado;
  motivo?: string;
  heredado?: boolean;
  onConfirmarMotivo?: () => void;
  onVuelve?: () => void;
  onCambiarMotivo?: () => void;
  onSeEntrega?: () => void;
}) {
  const devuelta = resultado?.resultado === 'devuelta';
  const entregada = resultado?.resultado === 'entregada';
  const s = useS();
  return (
    <Tarjeta estilo={s.bulto}>
      <View style={s.filaBulto}>
        <View style={{ flex: 1 }}>
          <Text style={s.producto}>{bulto.descripcion}</Text>
          <Text style={s.detalle}>
            {bulto.cantidad_bultos} {bulto.cantidad_bultos === 1 ? 'bulto' : 'bultos'} · {bulto.codigo_barras}
          </Text>
        </View>
        {/* Sin responder no lleva etiqueta: queda neutro, con las dos acciones disponibles. */}
        {entregada && <EtiquetaEstado texto="Se entrega" tono="exito" />}
        {devuelta && <EtiquetaEstado texto="Vuelve" tono="aviso" />}
      </View>

      {/* Lo elegido queda marcado y no se vuelve a tocar: para cambiar el motivo está «Cambiar motivo». */}
      {editable && (
        <View style={s.eleccion}>
          <Pressable
            onPress={onSeEntrega}
            disabled={entregada}
            style={[s.opcion, entregada && s.opcionEntrega]}
            accessibilityRole="radio"
            accessibilityState={{ selected: entregada }}
          >
            <Text style={[s.opcionTexto, entregada && s.opcionEntregaTexto]}>Se entrega</Text>
          </Pressable>
          <Pressable
            onPress={onVuelve}
            disabled={devuelta}
            style={[s.opcion, devuelta && s.opcionVuelve]}
            accessibilityRole="radio"
            accessibilityState={{ selected: devuelta }}
          >
            <Text style={[s.opcionTexto, devuelta && s.opcionVuelveTexto]}>Vuelve</Text>
          </Pressable>
        </View>
      )}

      {devuelta && (
        <View style={s.filaAcciones}>
          {!!motivo && <Text style={s.motivo}>Motivo: {motivo}</Text>}
          {heredado && (
            <Text style={s.heredado}>Venía de la parada completa: revísalo, puede que ya no sea cierto.</Text>
          )}
          <View style={s.botonesBulto}>
            {heredado && (
              <Pressable onPress={onConfirmarMotivo} style={s.accion} hitSlop={6}>
                <Text style={s.accionTexto}>Es correcto</Text>
              </Pressable>
            )}
            {onCambiarMotivo && (
              <Pressable onPress={onCambiarMotivo} style={s.accion} hitSlop={6}>
                <Text style={s.accionTexto}>Cambiar motivo</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </Tarjeta>
  );
}

const useS = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  centroTitulo: { fontSize: 17, fontWeight: '700', color: c.tinta, marginBottom: 10, textAlign: 'center' },
  error: { color: c.errorTexto, fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 19 },
  boton: { marginTop: 20 },
  destino: { marginBottom: 10 },
  tarjetaDireccion: { gap: 2 },
  etiqueta: { fontSize: 12, color: c.tintaSuave, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  lectura: { backgroundColor: c.infoFondo, borderRadius: 12, padding: 12, marginTop: 14 },
  lecturaTexto: { fontSize: 13, color: c.tinta, lineHeight: 19 },
  vacio: { textAlign: 'center', color: c.tintaSuave, fontSize: 13, marginTop: 30 },
  bulto: { padding: 14, marginBottom: 8 },
  eleccion: { flexDirection: 'row', gap: 10, marginTop: 12 },
  // 44 como mínimo: se usa con una mano, a veces con guantes.
  opcion: {
    flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: c.borde,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
  },
  opcionTexto: { fontSize: 14, fontWeight: '700', color: c.tinta },
  opcionEntrega: { backgroundColor: c.exitoFondo, borderColor: c.exitoTexto },
  opcionEntregaTexto: { color: c.exitoTexto },
  opcionVuelve: { backgroundColor: c.avisoFondo, borderColor: c.avisoTexto },
  opcionVuelveTexto: { color: c.avisoTexto },
  filaBulto: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entregarTodo: { marginTop: 12 },
  descartado: {
    fontSize: 13, color: c.avisoTexto, backgroundColor: c.avisoFondo, borderRadius: 10,
    padding: 10, marginTop: 12, overflow: 'hidden',
  },
  filaAcciones: { marginTop: 8, gap: 4 },
  botonesBulto: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16 },
  accion: { alignSelf: 'flex-end', minHeight: 44, minWidth: 44, justifyContent: 'center', marginTop: 4 },
  accionIzquierda: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  accionTexto: { color: c.primario, fontSize: 13, fontWeight: '700' },
  motivo: { fontSize: 13, color: c.tinta, fontWeight: '600' },
  heredado: { fontSize: 12, color: c.avisoTexto, backgroundColor: c.avisoFondo, borderRadius: 8, padding: 8, overflow: 'hidden' },
  parcial: { fontSize: 13, color: c.avisoTexto, fontWeight: '700', marginTop: 10 },
  fallida: { borderColor: c.errorTexto, marginTop: 12, gap: 8 },
  fallidaTitulo: { color: c.errorTexto, fontSize: 14, fontWeight: '700' },
  fallidaTexto: { color: c.tinta, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  filaMotivo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  enlace: { color: c.primario, fontSize: 13, fontWeight: '700' },
  pista: { fontSize: 12, color: c.tintaSuave, marginTop: 8 },
  observacion: { minHeight: 80, alignItems: 'flex-start', marginTop: 8 },
  observacionTexto: { fontSize: 14, textAlignVertical: 'top' },
  confirmar: { borderTopWidth: 1, borderTopColor: c.borde, paddingHorizontal: 20, paddingTop: 12, gap: 8, backgroundColor: c.superficie },
  falta: { fontSize: 12, color: c.tintaSuave, textAlign: 'center', marginTop: -2 },
  evidencia: { backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borde, borderRadius: 14, padding: 14, marginTop: 10, gap: 10 },
  evidenciaError: { borderColor: c.errorTexto, backgroundColor: c.errorFondo },
  evidenciaTitulo: { fontSize: 15, fontWeight: '700', color: c.tinta },
  filaEvidencia: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  miniatura: { width: 90, height: 90, borderRadius: 10, backgroundColor: c.fondo },
  estadoEvidencia: { fontSize: 13, fontWeight: '600', color: c.tintaSuave },
  filaBotones: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  mitad: { flex: 1 },
  nada: { marginTop: 8 },
  producto: { fontSize: 15, fontWeight: '700', color: c.tinta },
  detalle: { fontSize: 12, color: c.tintaSuave, marginTop: 2 },
}));
