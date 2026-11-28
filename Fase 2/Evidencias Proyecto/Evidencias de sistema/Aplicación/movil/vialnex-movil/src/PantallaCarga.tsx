import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, SectionList, Pressable, StyleSheet, TextInput,
  ActivityIndicator, RefreshControl, Image, Modal, ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ErrorApi, mensajeDeError } from './api';
import { avisar } from './dialogo';
import { prepararFoto, SinPermiso } from './fotos';
import CapacidadCamion from './CapacidadCamion';
import { BotonPrincipal, BotonSecundario, Campo, Etiqueta, EtiquetaEstado, Hoja, Tarjeta } from './componentes/Basicos';
import Encabezado, { BotonEncabezado } from './componentes/Encabezado';
import Icono from './componentes/Icono';
import { estadoLegible } from './formato';
import ProgresoOrden from './ProgresoOrden';
import SelectorCamion from './SelectorCamion';
import { Avance, confirmarCarga, detalleOrden, escanear, ordenFuera, registrarIncidencia, revertirPosicion, subirEvidencia, EstadoPosicion, Guia, OrdenDetalle, PosicionOrden, TipoIncidencia } from './ordenes';
import { cargarSilencio, guardarSilencio, Senal, senal } from './senales';
import { colorNivel, nivelOcupacion } from './umbrales';
import { parDeTono, Tono } from './tema/colores';
import { crearEstilos, useTema } from './tema/tema';
import { useCapacidad } from './useCapacidad';
import { elegirVehiculo, listarVehiculos, listaVieja, Vehiculo } from './vehiculos';

const ETIQUETA: Record<EstadoPosicion, string> = {
  pendiente: 'Pendiente', cargada: 'Cargada', sin_stock: 'Sin stock', danada: 'Dañada',
};
const TONO: Record<EstadoPosicion, Tono> = {
  pendiente: 'aviso', cargada: 'exito', sin_stock: 'neutro', danada: 'error',
};
// Cómo se nombra la marca que se va a deshacer: «Monitor 27 pulgadas · marcada como sin stock».
const MARCA: Record<EstadoPosicion, string> = {
  pendiente: 'pendiente', cargada: 'cargada', sin_stock: 'sin stock', danada: 'dañada',
};
const TONO_AVISO: Record<Senal, Tono> = { exito: 'exito', repetido: 'aviso', error: 'error' };

// Dentro de cada guía, los productos van agrupados por cómo están: lo que falta primero.
const GRUPOS: { titulo: string; incluye: (e: EstadoPosicion) => boolean }[] = [
  { titulo: 'Pendientes', incluye: (e) => e === 'pendiente' },
  { titulo: 'Con incidencia', incluye: (e) => e === 'sin_stock' || e === 'danada' },
  { titulo: 'Cargados', incluye: (e) => e === 'cargada' },
];

// La cámara entrega el mismo código muchas veces mientras sigue en cuadro.
const PAUSA_MISMO_CODIGO_MS = 2000;

// motivo: los dos rechazos por capacidad se muestran distinto (sección 4.1).
// sin_espacio: la pieza va en el próximo viaje. no_cabe: no entra en este camión; hay que cambiarlo.
// corregir: la posición ya marcada que el aviso ofrece corregir en el momento (POSICION_YA_MARCADA).
type Aviso = { senal: Senal; texto: string; motivo?: 'sin_espacio' | 'no_cabe'; corregir?: PosicionOrden };

// Para qué se abrió el selector de camión.
// inicio y cambio: POST /vehiculo. cierre: el vehiculo_id viaja en /confirmar.
type ModoSelector = 'inicio' | 'cambio' | 'cierre';
// primera: la primera sección de su guía, que lleva el número y el destino.
type Seccion = { guia?: Guia; numero: string; titulo: string; primera: boolean; data: PosicionOrden[] };

export default function PantallaCarga({ codigo, volver }: { codigo: string; volver: () => void }) {
  const [orden, setOrden] = useState<OrdenDetalle | null>(null);
  const [posiciones, setPosiciones] = useState<PosicionOrden[]>([]);
  const [avance, setAvance] = useState<Avance | null>(null);
  const [errorCarga, setErrorCarga] = useState('');
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [escrito, setEscrito] = useState('');
  const [escaneando, setEscaneando] = useState(false);
  const [silencio, setSilencio] = useState(false);
  const [resaltado, setResaltado] = useState<number | null>(null);
  const [permisoCamara, pedirPermisoCamara] = useCameraPermissions();
  const [incidencia, setIncidencia] = useState<PosicionOrden | null>(null);
  const [tipoIncidencia, setTipoIncidencia] = useState<TipoIncidencia>('sin_stock');
  const [observacion, setObservacion] = useState('');
  const [foto, setFoto] = useState<string | null>(null);
  const [guardandoIncidencia, setGuardandoIncidencia] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  // Corregir una marca: la posición a deshacer y la nota, obligatoria (queda en el historial).
  const [correccion, setCorreccion] = useState<PosicionOrden | null>(null);
  const [nota, setNota] = useState('');
  const [guardandoCorreccion, setGuardandoCorreccion] = useState(false);
  // Camión en que se está cargando. Su ocupación (de TODAS las órdenes a bordo) la da
  // GET /v2/ordenes/:id/capacidad a través de useCapacidad: al cambiar de camión se consulta de nuevo.
  const [vehiculo, setVehiculo] = useState<{ id: number; patente: string } | null>(null);
  const capacidad = useCapacidad(codigo, vehiculo?.id ?? null);
  const [selector, setSelector] = useState<ModoSelector | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [errorSelector, setErrorSelector] = useState('');
  const [recargarLista, setRecargarLista] = useState(false);
  // Refs y no estado: la cámara dispara más rápido de lo que React vuelve a dibujar.
  const ocupado = useRef(false);
  // Ocupado por un escaneo (no por una incidencia o el cierre): lo que llegue del lector va a la cola.
  const escaneoEnCurso = useRef(false);
  const cola = useRef<string[]>([]);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const ultimo = useRef({ codigo: '', en: 0 });
  const insets = useSafeAreaInsets();
  const { c } = useTema();
  const s = useS();

  const cargar = useCallback(async () => {
    setErrorCarga('');
    try {
      const d = await detalleOrden(codigo);
      setOrden(d);
      setPosiciones(d.posiciones);
      setAvance(d.avance);
      // Si el detalle no trae camión se conserva el elegido en esta pantalla.
      if (d.vehiculoCarga) setVehiculo(d.vehiculoCarga);
      return d;
    } catch (e) {
      setErrorCarga(mensajeDeError(e));
      return null;
    }
  }, [codigo]);

  useEffect(() => {
    cargar()
      .then((d) => {
        // Sin camión no se puede escanear (ORDEN_SIN_VEHICULO): se pide apenas se abre la orden.
        if (d && !d.vehiculoCarga) abrirSelector('inicio');
      })
      .finally(() => setCargando(false));
    cargarSilencio().then(setSilencio);
  }, [cargar]);

  const abrirSelector = (modo: ModoSelector) => {
    setEscaneando(false);
    setErrorSelector('');
    setSelector(modo);
  };

  const cerrarSelector = () => {
    setSelector(null);
    setErrorSelector('');
    setRecargarLista(false);
  };

  // La orden ya no es de quien carga, no existe o se cerró: no hay nada más que hacer aquí.
  const salirDeLaOrden = (mensaje: string) => {
    setEscaneando(false);
    setSelector(null);
    setIncidencia(null);
    setCorreccion(null);
    avisar(codigo, mensaje, [{ text: 'Volver a la lista', onPress: volver }], { cancelable: false });
  };

  const elegirCamion = async (v: Vehiculo) => {
    if (!orden || !selector) return;

    // En el cierre no se llama a /vehiculo: el cambio viaja en /confirmar con las mismas comprobaciones.
    if (selector === 'cierre') {
      cerrarSelector();
      solicitarCierre(v);
      return;
    }

    setEligiendo(true);
    setErrorSelector('');
    try {
      const r = await elegirVehiculo(orden.id, v.id);
      // Camión distinto: useCapacidad descarta el anterior y consulta el nuevo. Mismo camión: se refresca.
      if (r.vehiculo.id === vehiculo?.id) capacidad.refrescar();
      setVehiculo(r.vehiculo);
      setAvance(r.avance);
      setAviso({ senal: 'exito', texto: r.mensaje });
      cerrarSelector();
    } catch (e) {
      const mensaje = mensajeDeError(e);
      if (e instanceof ErrorApi && ordenFuera(e.codigo)) {
        salirDeLaOrden(mensaje);
        return;
      }
      // SUPERA_PESO, SUPERA_VOLUMEN, NO_CABE_EN_VEHICULO: lo ya cargado no cabe en ese camión.
      // VEHICULO_NO_EXISTE / VEHICULO_NO_OPERATIVO: además, la lista del teléfono quedó vieja.
      setErrorSelector(mensaje);
      if (e instanceof ErrorApi && listaVieja(e.codigo)) setRecargarLista(true);
    } finally {
      setEligiendo(false);
    }
  };

  // Refrescar a mano sirve cuando otra persona carga la misma orden.
  const refrescar = () => {
    setRefrescando(true);
    Promise.all([cargar(), vehiculo ? capacidad.refrescar() : null]).finally(() => setRefrescando(false));
  };

  const reintentar = () => {
    setCargando(true);
    cargar().finally(() => setCargando(false));
  };

  const alternarSilencio = () => {
    const nuevo = !silencio;
    setSilencio(nuevo);
    guardarSilencio(nuevo);
  };

  // Posiciones agrupadas por guía, en el orden en que llegan, y dentro de cada guía por estado.
  const secciones = useMemo<Seccion[]>(() => {
    const porGuia = new Map<number, PosicionOrden[]>();
    for (const p of posiciones) {
      if (!porGuia.has(p.guia_id)) porGuia.set(p.guia_id, []);
      porGuia.get(p.guia_id)!.push(p);
    }
    const lista: Seccion[] = [];
    for (const [guiaId, deLaGuia] of porGuia) {
      const guia = orden?.guias.find((g) => g.id === guiaId);
      let primera = true;
      for (const g of GRUPOS) {
        const data = deLaGuia.filter((p) => g.incluye(p.estado));
        if (!data.length) continue;
        lista.push({ guia, numero: deLaGuia[0].guia_numero, titulo: g.titulo, primera, data });
        primera = false;
      }
    }
    return lista;
  }, [posiciones, orden]);

  // Solo se marca lo que la API confirmó; no se hace un GET después (la respuesta trae el avance).
  const marcarCargada = (cumple: (p: PosicionOrden) => boolean) =>
    setPosiciones((prev) => prev.map((p) => (cumple(p) ? { ...p, estado: 'cargada' } : p)));

  const resaltar = (id: number) => {
    setResaltado(id);
    setTimeout(() => setResaltado((r) => (r === id ? null : r)), 1500);
  };

  // origen 'texto': el campo, que recibe el lector físico (escribe el código y un Enter).
  // origen 'camara': la cámara, que entrega el mismo código muchas veces mientras sigue en cuadro.
  const procesar = async (crudo: string, origen: 'texto' | 'camara' = 'camara') => {
    const cb = crudo.trim();
    if (!cb || !orden) return;

    if (ocupado.current) {
      if (origen === 'camara') return;
      // Un lector físico no espera: si llega otro código mientras se registra uno, va a la cola y se
      // envía después. Antes se descartaba sin sonido ni aviso.
      if (escaneoEnCurso.current) {
        cola.current.push(cb);
        return;
      }
      // Ocupado con una incidencia o el cierre: no se encola (la orden puede cerrarse), se avisa.
      senal('error');
      setAviso({ senal: 'error', texto: `No se registró ${cb}: espera a que termine y vuelve a escanearlo.` });
      return;
    }

    // La pausa por código repetido es para la cámara. Por el campo, cada lectura se envía: si se
    // repite, la API lo dice (POSICION_YA_CARGADA) con su sonido.
    const ahora = Date.now();
    if (origen === 'camara' && cb === ultimo.current.codigo && ahora - ultimo.current.en < PAUSA_MISMO_CODIGO_MS) return;
    ultimo.current = { codigo: cb, en: ahora };

    ocupado.current = true;
    escaneoEnCurso.current = true;
    setEnviando(true);
    try {
      const r = await escanear(orden.id, cb);
      // La ocupación global se consulta aparte, con una sola consulta aunque se escanee seguido.
      // Solo cuando lo que pasó pudo cambiarla (o explicarla): no ante un código desconocido.
      if (r.tipo === 'cargada' || r.tipo === 'repetida' || r.tipo === 'sin_espacio' || r.tipo === 'no_cabe') {
        capacidad.refrescar();
      }
      switch (r.tipo) {
        case 'cargada':
          senal('exito');
          setAvance(r.avance);
          marcarCargada((p) => p.id === r.posicionId);
          resaltar(r.posicionId);
          setAviso({ senal: 'exito', texto: r.mensaje });
          break;
        case 'repetida': {
          senal('repetido');
          // Probablemente otra persona la cargó: el avance de la API está más al día que la pantalla.
          if (r.avance) setAvance(r.avance);
          marcarCargada((p) => p.codigo_barras === cb);
          const p = posiciones.find((x) => x.codigo_barras === cb);
          if (p) resaltar(p.id);
          setAviso({ senal: 'repetido', texto: r.mensaje });
          break;
        }
        case 'sin_espacio':
          // El camión se llenó: la pieza queda pendiente para el próximo viaje. Se puede seguir con otras.
          senal('error');
          setAviso({ senal: 'repetido', texto: r.mensaje, motivo: 'sin_espacio' });
          break;
        case 'no_cabe':
          // No entra por dimensiones: vaciar el camión no la hace más corta. Se ofrece cambiar de camión.
          senal('error');
          setEscaneando(false);
          setAviso({ senal: 'error', texto: r.mensaje, motivo: 'no_cabe' });
          break;
        case 'sin_vehiculo':
          senal('error');
          setVehiculo(null);
          setAviso({ senal: 'error', texto: r.mensaje });
          abrirSelector('inicio');
          break;
        case 'marcada': {
          // Quien se equivocó está con el bulto delante: se le ofrece corregir ahí mismo.
          senal('error');
          const esta = (x: PosicionOrden) => (r.posicionId ? x.id === r.posicionId : x.codigo_barras === cb);
          let p = posiciones.find(esta);
          // La pantalla puede estar vieja (la marcó otra persona): se relee el detalle para nombrarla bien.
          if (!p || p.estado === 'pendiente' || p.estado === 'cargada') {
            const d = await cargar();
            p = d?.posiciones.find(esta);
          }
          if (p && p.estado !== 'pendiente') {
            resaltar(p.id);
            setAviso({ senal: 'error', texto: `${p.descripcion} ya está marcada como ${MARCA[p.estado]}.`, corregir: p });
          } else {
            setAviso({ senal: 'error', texto: `${cb} ya está marcada. Desliza la lista hacia abajo para actualizarla.` });
          }
          break;
        }
        case 'orden_fuera':
          senal('error');
          setAviso({ senal: 'error', texto: r.mensaje });
          salirDeLaOrden(r.mensaje);
          break;
        case 'error':
          senal('error');
          setAviso({ senal: 'error', texto: r.mensaje });
          break;
      }
    } finally {
      ocupado.current = false;
      escaneoEnCurso.current = false;
      setEnviando(false);
      const siguiente = cola.current.shift();
      if (siguiente) {
        procesar(siguiente, 'texto');
      } else if (origen === 'texto') {
        // Con éxito o con error, el campo queda listo para la próxima lectura sin tocar nada.
        enfocarCampo();
      }
    }
  };

  const enfocarCampo = () => setTimeout(() => campo.current?.focus(), 0);

  const enviarEscrito = () => {
    const cb = escrito;
    setEscrito('');
    procesar(cb, 'texto');
  };

  const abrirCamara = async () => {
    if (!permisoCamara?.granted) {
      const r = await pedirPermisoCamara();
      if (!r.granted) {
        avisar(
          'Sin acceso a la cámara',
          'Habilita la cámara en los permisos de la aplicación, o escribe el código a mano.'
        );
        return;
      }
    }
    setEscaneando(true);
  };

  const abrirIncidencia = (posicion: PosicionOrden) => {
    if (ocupado.current || guardandoIncidencia || posicion.estado !== 'pendiente') return;
    setEscaneando(false);
    setIncidencia(posicion);
    setTipoIncidencia('sin_stock');
    setObservacion('');
    setFoto(null);
    setAviso(null);
  };

  const elegirFoto = async (camara: boolean) => {
    try {
      const uri = await prepararFoto(camara);
      if (uri) setFoto(uri);
    } catch (e) {
      if (e instanceof SinPermiso) avisar('Permiso necesario', e.message);
      else avisar('No se pudo preparar la fotografía', mensajeDeError(e));
    }
  };

  const confirmarIncidencia = () => {
    if (!incidencia || guardandoIncidencia) return;
    if (tipoIncidencia === 'danada' && !foto) {
      avisar('Falta fotografía', 'Una posición dañada necesita al menos una fotografía.');
      return;
    }
    const posicionActual = incidencia;
    const tipoActual = tipoIncidencia;
    const notaActual = observacion.trim();
    const fotoActual = foto;
    avisar(
      'Confirmar incidencia',
      `¿Registrar «${ETIQUETA[tipoActual]}» para ${posicionActual.descripcion}? Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Confirmar', style: 'destructive', onPress: async () => {
          if (ocupado.current) return;
          ocupado.current = true;
          setGuardandoIncidencia(true);
          try {
            const evidencia = fotoActual ? await subirEvidencia(fotoActual) : undefined;
            const resultado = await registrarIncidencia(
              orden!.id, posicionActual.id, tipoActual, notaActual, evidencia
            );
            setAvance(resultado.avance);
            // Una incidencia no sube nada al camión, pero se consulta igual: manda el servidor.
            capacidad.refrescar();
            setPosiciones((prev) => prev.map((p) => p.id === posicionActual.id
              ? { ...p, estado: tipoActual, observaciones: notaActual || null, foto_url: evidencia ?? null }
              : p));
            setIncidencia(null);
            // El contrato solo asegura el avance en la respuesta; el mensaje puede no venir.
            setAviso({
              senal: 'exito',
              texto: resultado.mensaje || `${ETIQUETA[tipoActual]} registrada: ${posicionActual.descripcion}`,
            });
            resaltar(posicionActual.id);
          } catch (e) {
            const mensaje = mensajeDeError(e);
            if (e instanceof ErrorApi && ordenFuera(e.codigo)) {
              salirDeLaOrden(mensaje);
            } else {
              avisar('No se pudo registrar la incidencia', mensaje);
            }
          } finally {
            ocupado.current = false;
            setGuardandoIncidencia(false);
          }
        } },
      ]
    );
  };

  // Corregir: solo lo que no está pendiente (cargada, sin stock o dañada). En una pendiente no hay nada que deshacer.
  const abrirCorreccion = (posicion: PosicionOrden) => {
    if (ocupado.current || guardandoCorreccion || posicion.estado === 'pendiente') return;
    setEscaneando(false);
    setCorreccion(posicion);
    setNota('');
  };

  const confirmarCorreccion = async () => {
    const notaActual = nota.trim();
    // La base exige la nota; el botón ya lo impide, esto es solo resguardo.
    if (!correccion || !orden || guardandoCorreccion || !notaActual || ocupado.current) return;
    const posicionActual = correccion;
    ocupado.current = true;
    setGuardandoCorreccion(true);
    try {
      const resultado = await revertirPosicion(orden.id, posicionActual.id, notaActual);
      // Contadores y barra salen del avance del servidor: nada se recalcula en el teléfono.
      setAvance(resultado.avance);
      // Deshacer una carga baja bultos del camión: la ocupación se consulta de nuevo.
      capacidad.refrescar();
      // El servidor no borra la marca anterior (el historial la conserva); en la lista la posición
      // vuelve a pendiente, sin la observación ni la foto de la marca deshecha.
      setPosiciones((prev) => prev.map((p) => p.id === posicionActual.id
        ? { ...p, estado: 'pendiente', marcada_en: null, marcada_por_nombre: null, observaciones: null, foto_url: null }
        : p));
      setCorreccion(null);
      setAviso({ senal: 'exito', texto: resultado.mensaje || `${posicionActual.descripcion} vuelve a pendiente` });
      resaltar(posicionActual.id);
    } catch (e) {
      const codigoError = e instanceof ErrorApi ? e.codigo : undefined;
      // Por código, no por texto.
      if (codigoError === 'ORDEN_CERRADA') {
        // Después del cierre la base no lo permite: es el único caso en que se manda a otro lado.
        salirDeLaOrden('La orden ya se cerró: la corrección se pide a despacho.');
      } else if (ordenFuera(codigoError)) {
        salirDeLaOrden(mensajeDeError(e));
      } else if (codigoError === 'POSICION_NO_MARCADA') {
        setCorreccion(null);
        setAviso({ senal: 'repetido', texto: 'Esa posición ya está pendiente.' });
        cargar();
      } else if (codigoError === 'SIN_PERMISO') {
        avisar('No se pudo corregir', 'Tu cuenta no puede corregir esta orden.');
      } else if (codigoError === 'FALTA_NOTA') {
        avisar('Falta la nota', 'Escribe por qué se corrige: queda en el historial de la orden.');
      } else {
        avisar('No se pudo corregir', mensajeDeError(e));
      }
    } finally {
      ocupado.current = false;
      setGuardandoCorreccion(false);
    }
  };

  // Resumen de cierre, sobre el detalle recién pedido. Cada estado en posiciones Y bultos, rotulados:
  // es la última pantalla antes de cerrar y dos números distintos no pueden llamarse igual.
  const contar = (lista: PosicionOrden[]) => {
    const de = (estado: EstadoPosicion) => {
      const del = lista.filter((p) => p.estado === estado);
      const pos = del.length;
      const bul = del.reduce((n, p) => n + p.cantidad_bultos, 0);
      return `${pos} ${pos === 1 ? 'posición' : 'posiciones'} · ${bul} ${bul === 1 ? 'bulto' : 'bultos'}`;
    };
    return { cargadas: de('cargada'), sinStock: de('sin_stock'), danadas: de('danada'), pendientes: de('pendiente') };
  };

  // otroCamion: elegido con «Cambiar camión» desde el resumen. Viaja en /confirmar, no en /vehiculo.
  const solicitarCierre = async (otroCamion?: Vehiculo) => {
    if (!orden || cerrando || enviando || guardandoIncidencia || ocupado.current) return;
    setEscaneando(false);
    // La lista de patentes se pide al abrir el cierre, para que «Cambiar camión» responda al tiro.
    listarVehiculos().catch(() => {});

    // Es la última oportunidad de notar un error: el resumen tiene que incluir lo que hayan
    // marcado otras personas en esta misma orden, así que se relee el detalle antes de mostrarlo.
    ocupado.current = true;
    setCerrando(true);
    let resumen = contar(posiciones);
    try {
      // Detalle y capacidad al día, en paralelo: el resumen es la última oportunidad de notar un error.
      const [d] = await Promise.all([detalleOrden(codigo), vehiculo ? capacidad.refrescar() : null]);
      setOrden(d);
      setPosiciones(d.posiciones);
      setAvance(d.avance);
      resumen = contar(d.posiciones);
    } catch (e) {
      // ORDEN_CERRADA u ORDEN_NO_EXISTE: el cierre no tiene sentido. Otro error: se cancela,
      // porque un resumen desactualizado es justo lo que este paso quiere evitar.
      const mensajeError = mensajeDeError(e);
      if (e instanceof ErrorApi && ordenFuera(e.codigo)) {
        salirDeLaOrden(mensajeError);
      } else {
        avisar('No se pudo preparar el resumen', mensajeError);
      }
      return;
    } finally {
      ocupado.current = false;
      setCerrando(false);
    }

    // Patente y ocupación de TODO el camión, tal como las dio /capacidad. Lo que falta, se dice.
    const cap = capacidad.actual();
    const conUnidad = (n: number | null, unidad: string) =>
      n == null ? 'sin información' : `${n.toLocaleString('es-CL')} ${unidad}`;
    let lineaCamion: string;
    if (otroCamion) {
      lineaCamion =
        `Camión: ${otroCamion.patente} (cambiado desde ${vehiculo?.patente ?? 'ninguno'})\n` +
        'La capacidad del camión nuevo se comprueba al confirmar.';
    } else if (cap) {
      lineaCamion =
        `Camión: ${cap.patente} (${cap.ordenesABordo} ${cap.ordenesABordo === 1 ? 'orden' : 'órdenes'} a bordo)\n` +
        `Peso del camión: ${conUnidad(cap.pesoKg, 'kg')} de ${conUnidad(cap.capacidadKg, 'kg')}` +
        ` (${conUnidad(cap.porcentajePeso, '%')})\n` +
        `Disponible: ${conUnidad(cap.pesoDisponibleKg, 'kg')}` +
        (cap.excedido ? '\nCapacidad excedida' : '') +
        (cap.sinDatos.length ? `\nCapacidad sin comprobar (falta: ${cap.sinDatos.join(', ')})` : '');
    } else {
      // Sin camión, o /capacidad no respondió: no se inventa una ocupación.
      lineaCamion = `Camión: ${vehiculo?.patente ?? 'sin elegir'}\nOcupación del camión: sin información`;
    }

    const mensaje =
      `Cargadas: ${resumen.cargadas}\n` +
      `Sin stock: ${resumen.sinStock}\n` +
      `Dañadas: ${resumen.danadas}\n` +
      `Pendientes: ${resumen.pendientes}\n\n` +
      `${lineaCamion}\n\n` +
      '¿Confirmar el cierre de esta carga? Esta operación no se puede deshacer.';
    avisar('Resumen de cierre', mensaje, [
      { text: 'Seguir revisando', style: 'cancel' },
      // No es el flujo normal: solo si se terminó usando otro camión (sección 4.3).
      { text: 'Cambiar camión', onPress: () => abrirSelector('cierre') },
      { text: 'Confirmar carga', onPress: async () => {
        if (ocupado.current) return;
        ocupado.current = true;
        setCerrando(true);
        try {
          const resultado = await confirmarCarga(orden.id, otroCamion?.id);
          setAvance(resultado.avance);
          if (resultado.vehiculo) setVehiculo(resultado.vehiculo);
          const complemento = resultado.estado === 'carga_parcial' && resultado.requiereReposicion
            ? '\n\nQuedaron posiciones para reposición.' : '';
          avisar(
            resultado.estado === 'carga_parcial' ? 'Carga parcial' : 'Carga completa',
            resultado.mensaje + complemento,
            [{ text: 'Volver a órdenes', onPress: volver }],
            { cancelable: false }
          );
        } catch (e) {
          const mensajeError = mensajeDeError(e);
          const codigoError = e instanceof ErrorApi ? e.codigo : undefined;
          if (ordenFuera(codigoError) || codigoError === 'SIN_POSICIONES') {
            salirDeLaOrden(mensajeError);
          } else if (listaVieja(codigoError)) {
            // El camión ya no existe o no está operativo: recargar la lista y volver a elegir.
            setRecargarLista(true);
            setErrorSelector(mensajeError);
            setSelector('cierre');
          } else if (codigoError === 'ORDEN_SIN_VEHICULO') {
            // No debería pasar (se eligió al empezar), pero la salida es la misma: elegir camión.
            setVehiculo(null);
            setErrorSelector(mensajeError);
            setSelector('inicio');
          } else {
            // POSICIONES_PENDIENTES, NINGUNA_CARGADA, SUPERA_PESO / SUPERA_VOLUMEN /
            // NO_CABE_EN_VEHICULO (al cambiar de camión en el cierre): el texto del servidor explica el motivo.
            avisar('No se pudo cerrar la carga', mensajeError);
            // La orden sigue en bodega: la ocupación pudo cambiar (otra orden del mismo camión).
            capacidad.refrescar();
          }
        } finally {
          ocupado.current = false;
          setCerrando(false);
        }
      } },
    ]);
  };


  // --- Estados de la carga del detalle ---

  if (cargando) {
    return (
      <View style={[s.pantalla, s.centro]}>
        <ActivityIndicator color={c.primario} size="large" />
      </View>
    );
  }

  if (!orden || !avance) {
    return (
      <View style={s.pantalla}>
        <Encabezado volver={{ texto: 'Órdenes', onPress: volver }} titulo={codigo} />
        <View style={s.centro}>
          <Text style={s.centroTitulo}>No se pudo abrir {codigo}</Text>
          <Text style={s.error}>{errorCarga}</Text>
          <BotonPrincipal texto="Reintentar" onPress={reintentar} estilo={s.botonCentro} />
          <BotonSecundario texto="Volver a la lista" onPress={volver} estilo={s.botonCentro} />
        </View>
      </View>
    );
  }

  // Franja fija: una línea del camión y una de la orden. Lo desconocido se dice, no se pone en cero.
  const cap = capacidad.datos;
  const textoFranjaCamion = !vehiculo
    ? 'Sin camión elegido'
    : cap
      ? `${cap.patente} · ` +
        (cap.porcentajePeso == null ? 'ocupación sin información' : `${cap.porcentajePeso} % del peso`) +
        (cap.pesoDisponibleKg == null ? '' : ` · disponible ${cap.pesoDisponibleKg.toLocaleString('es-CL')} kg`)
      : capacidad.cargando
        ? `${vehiculo.patente} · consultando capacidad…`
        : `${vehiculo.patente} · capacidad sin información`;
  const colorFranja = colorNivel(c, cap ? nivelOcupacion(cap.porcentajePeso, cap.excedido) : 'desconocida');
  // En posiciones, la misma unidad y el mismo porcentaje de la lista y de la tarjeta de la orden.
  const textoFranjaOrden =
    `${orden.codigo}: ${avance.cargadas} de ${avance.posiciones} ` +
    `${avance.posiciones === 1 ? 'posición' : 'posiciones'} · ${avance.porcentaje} %`;
  const parAviso = aviso ? parDeTono(c, TONO_AVISO[aviso.senal]) : null;
  const bloqueado = enviando || guardandoIncidencia || guardandoCorreccion || cerrando;

  return (
    <View style={s.pantalla}>
      <Encabezado
        volver={{ texto: 'Órdenes', onPress: volver }}
        acciones={
          <BotonEncabezado
            icono={silencio ? 'silencio' : 'sonido'}
            onPress={alternarSilencio}
            etiqueta={silencio ? 'Sonido apagado. Tocar para encenderlo' : 'Sonido encendido. Tocar para silenciarlo'}
          />
        }
        titulo={orden.codigo}
        contexto={
          `${vehiculo?.patente ?? 'Sin camión'} · ${estadoLegible(orden.estado)}` +
          (orden.ordenOrigenCodigo ? ` · Reposición de ${orden.ordenOrigenCodigo}` : '')
        }
      />

      {/* Franja siempre visible mientras se escanea: lo esencial de las dos tarjetas, que están
          completas al inicio de la lista. Camión (todas las órdenes) y orden (solo esta), separados. */}
      <View style={s.franja} accessible accessibilityLabel={textoFranjaCamion + '. ' + textoFranjaOrden}>
        <View style={s.franjaFila}>
          <View style={[s.franjaPunto, { backgroundColor: colorFranja }]} />
          <Text style={s.franjaTexto} numberOfLines={1}>{textoFranjaCamion}</Text>
        </View>
        <Text style={s.franjaOrden} numberOfLines={1}>{textoFranjaOrden}</Text>
      </View>

      {escaneando && (
        <View style={s.camaraBloque}>
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'code128', 'code39', 'qr'] }}
            onBarcodeScanned={enviando || guardandoIncidencia || cerrando ? undefined : ({ data }) => procesar(data)}
          />
          <View style={s.mira} />
          <View style={s.camaraBarra}>
            <Text style={s.camaraTexto}>{enviando ? 'Registrando…' : 'Apunta al código'}</Text>
            <Pressable style={s.camaraCerrar} onPress={() => setEscaneando(false)}>
              <Text style={s.camaraCerrarTexto}>Terminar</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* El último resultado queda a la vista: el bodeguero mira el producto, no la pantalla. */}
      {aviso && parAviso && (
        <View style={[s.aviso, { backgroundColor: parAviso.fondo, borderLeftColor: parAviso.texto }]}>
          {aviso.motivo === 'sin_espacio' && <Text style={[s.avisoTitulo, { color: parAviso.texto }]}>Va en el próximo viaje</Text>}
          {aviso.motivo === 'no_cabe' && <Text style={[s.avisoTitulo, { color: parAviso.texto }]}>No entra en este camión</Text>}
          {/* El mensaje del servidor trae las medidas de la pieza y del furgón: tal cual. */}
          <Text style={[s.avisoTexto, { color: parAviso.texto }]}>{aviso.texto}</Text>
          {aviso.motivo === 'no_cabe' && (
            <BotonSecundario texto="Cambiar camión" onPress={() => abrirSelector('cambio')} tono="error" estilo={s.avisoBoton} />
          )}
          {aviso.corregir && (
            <View style={[s.avisoAcciones, s.avisoBoton]}>
              <BotonSecundario texto="Corregir" onPress={() => abrirCorreccion(aviso.corregir!)}
                deshabilitado={bloqueado} tono="error" estilo={s.mitad} />
              <BotonSecundario texto="Cerrar" onPress={() => setAviso(null)} tono="error" estilo={s.mitad} />
            </View>
          )}
        </View>
      )}
      {!!errorCarga && <Text style={[s.error, s.errorArriba]}>{errorCarga}</Text>}

      {!vehiculo ? (
        // Sin camión el servidor rechaza el escaneo (ORDEN_SIN_VEHICULO): primero se elige.
        <View style={s.entrada}>
          <Text style={s.sinCamion}>Elige el camión antes de escanear.</Text>
          <BotonPrincipal texto="Elegir camión" icono="camion" onPress={() => abrirSelector('inicio')} />
        </View>
      ) : (
      <View style={s.entrada}>
        <Etiqueta texto="Escanear o escribir código" />
        <View style={s.filaEscaneo}>
          {/* También recibe lectores físicos que escriben el código y un Enter. Nunca se deshabilita:
              en Android un campo no editable pierde el foco y la lectura siguiente del lector no entra
              en ninguna parte, sin sonido. El doble envío lo evita el candado `ocupado` (con cola). */}
          <Campo
            ref={campo}
            estiloCaja={s.campoEscaneo}
            value={escrito}
            onChangeText={setEscrito}
            onSubmitEditing={enviarEscrito}
            submitBehavior="submit"
            returnKeyType="send"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Código de barras"
          />
          <Pressable
            style={({ pressed }) => [s.botonCamara, pressed && { opacity: 0.85 }]}
            onPress={escaneando ? () => setEscaneando(false) : abrirCamara}
            accessibilityRole="button"
            accessibilityLabel={escaneando ? 'Cerrar la cámara' : 'Escanear con la cámara'}
          >
            <Icono nombre="escanear" color={c.sobreOscuro} tamano={22} />
          </Pressable>
        </View>
      </View>
      )}

      <SectionList
        sections={secciones}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={s.lista}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} colors={[c.primario]} tintColor={c.primario} />}
        ListHeaderComponent={
          <View style={s.tarjetas}>
            <ProgresoOrden codigo={orden.codigo} avance={avance} />
            {vehiculo ? (
              <CapacidadCamion
                patente={vehiculo.patente}
                datos={capacidad.datos}
                cargando={capacidad.cargando}
                error={capacidad.error}
                onReintentar={capacidad.refrescar}
                onCambiar={() => abrirSelector('cambio')}
                deshabilitado={bloqueado}
              />
            ) : (
              // Sin camión no hay capacidad que mostrar: ni cero ni una estimación.
              <Tarjeta estilo={s.sinCamionTarjeta}>
                <Text style={s.sinCamionTitulo}>Capacidad del camión</Text>
                <Text style={s.sinCamionTexto}>Sin camión elegido: elige uno para ver su ocupación.</Text>
              </Tarjeta>
            )}
            <Text style={s.productos}>Productos</Text>
          </View>
        }
        ListEmptyComponent={<Text style={s.vacio}>Esta orden no tiene posiciones.</Text>}
        renderSectionHeader={({ section }) => (
          <View>
            {section.primera && (
              <View style={s.guia}>
                <Text style={s.guiaNumero}>Guía {section.numero}</Text>
                {section.guia && (
                  <Text style={s.guiaDetalle} numberOfLines={2}>
                    {/* Sin comuna (ventas viejas): se omite, sin dejar el separador suelto. */}
                    {[section.guia.cliente, section.guia.comuna_destino].filter(Boolean).join(' · ')}
                  </Text>
                )}
              </View>
            )}
            <Text style={s.grupo}>
              {section.titulo} · {section.data.length}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <View style={[s.item, resaltado === item.id && s.itemResaltado]}>
            {item.estado === 'cargada' && (
              <View style={s.visto}>
                <Icono nombre="visto" color={c.primario} tamano={16} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={s.producto}>{item.descripcion}</Text>
              <Text style={s.detalle}>
                {item.cantidad_bultos} {item.cantidad_bultos === 1 ? 'bulto' : 'bultos'} · {item.codigo_barras}
              </Text>
              {!!item.marcada_por_nombre && item.estado !== 'pendiente' && (
                <Text style={s.detalle}>Por {item.marcada_por_nombre}</Text>
              )}
              {!!item.observaciones && <Text style={s.detalle}>{item.observaciones}</Text>}
            </View>
            <View style={s.itemAcciones}>
              <EtiquetaEstado texto={ETIQUETA[item.estado]} tono={TONO[item.estado]} />
              {item.estado === 'pendiente' && (
                <Pressable
                  onPress={() => abrirIncidencia(item)}
                  disabled={bloqueado}
                  style={[s.botonIncidencia, bloqueado && s.deshabilitado]}
                  accessibilityRole="button"
                  accessibilityLabel={`Registrar incidencia de ${item.descripcion}`}
                >
                  <Text style={s.botonIncidenciaTexto}>Incidencia</Text>
                </Pressable>
              )}
              {item.estado !== 'pendiente' && (
                <Pressable
                  onPress={() => abrirCorreccion(item)}
                  disabled={bloqueado}
                  style={[s.botonCorregir, bloqueado && s.deshabilitado]}
                  accessibilityRole="button"
                  accessibilityLabel={`Corregir ${item.descripcion}, marcada como ${MARCA[item.estado]}`}
                >
                  <Text style={s.botonCorregirTexto}>Corregir</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
      />

      {/* Barra fija al pie. Lo pendiente sale del avance del servidor, en posiciones. */}
      <View style={[s.pie, { paddingBottom: insets.bottom + 12 }]}>
        <BotonPrincipal
          texto="Confirmar cierre de carga"
          onPress={() => solicitarCierre()}
          deshabilitado={enviando || guardandoIncidencia || guardandoCorreccion}
          cargando={cerrando}
        />
        {avance.pendientes > 0 && (
          <Text style={s.pieTexto}>
            {avance.pendientes === 1 ? 'Queda 1 posición pendiente' : `Quedan ${avance.pendientes} posiciones pendientes`}
          </Text>
        )}
      </View>

      <Modal visible={!!incidencia} animationType="slide" transparent onRequestClose={() => { if (!guardandoIncidencia) setIncidencia(null); }}>
        <Hoja>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.modalPanel}>
            <Text style={s.modalTitulo}>Registrar incidencia</Text>
            <Text style={s.modalProducto}>{incidencia?.descripcion} · {incidencia?.codigo_barras}</Text>
            <Text style={s.modalEtiqueta}>Tipo de incidencia</Text>
            <View style={s.modalTipos}>
              {(['sin_stock', 'danada'] as TipoIncidencia[]).map((tipo) => (
                <Pressable key={tipo} disabled={guardandoIncidencia} onPress={() => setTipoIncidencia(tipo)}
                  style={[s.modalTipo, tipoIncidencia === tipo && s.modalTipoActivo]}
                  accessibilityRole="radio" accessibilityState={{ selected: tipoIncidencia === tipo }}>
                  <Text style={[s.modalTipoTexto, tipoIncidencia === tipo && s.modalTipoTextoActivo]}>
                    {ETIQUETA[tipo]}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={s.modalEtiqueta}>Fotografía {tipoIncidencia === 'danada' ? '(obligatoria)' : '(opcional)'}</Text>
            {foto && <Image source={{ uri: foto }} style={s.modalFoto} resizeMode="contain" />}
            <View style={s.modalTipos}>
              <BotonSecundario texto="Tomar foto" deshabilitado={guardandoIncidencia} onPress={() => elegirFoto(true)} estilo={s.mitad} />
              <BotonSecundario texto="Galería" deshabilitado={guardandoIncidencia} onPress={() => elegirFoto(false)} estilo={s.mitad} />
            </View>
            <Text style={s.modalEtiqueta}>Observación</Text>
            <Campo value={observacion} onChangeText={setObservacion} editable={!guardandoIncidencia}
              placeholder="Describe la incidencia" multiline estiloCaja={s.modalObservacion} style={s.modalObservacionTexto} />
            {guardandoIncidencia && <ActivityIndicator size="large" color={c.primario} />}
            <BotonPrincipal
              texto={guardandoIncidencia ? 'Registrando…' : 'Registrar incidencia'}
              deshabilitado={guardandoIncidencia || (tipoIncidencia === 'danada' && !foto)}
              onPress={confirmarIncidencia}
            />
            <Pressable disabled={guardandoIncidencia} onPress={() => setIncidencia(null)} style={s.modalCancelar}>
              <Text style={s.modalCancelarTexto}>Cancelar</Text>
            </Pressable>
          </ScrollView>
        </Hoja>
      </Modal>

      <Modal visible={!!correccion} animationType="slide" transparent onRequestClose={() => { if (!guardandoCorreccion) setCorreccion(null); }}>
        <Hoja>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.modalPanel}>
            <Text style={s.modalTitulo}>Corregir</Text>
            <Text style={s.modalProducto}>
              {correccion?.descripcion} · marcada como {correccion ? MARCA[correccion.estado] : ''}
            </Text>
            <Text style={s.modalProducto}>Vuelve a pendiente. La marca anterior no se borra.</Text>
            <Text style={s.modalEtiqueta}>Nota (obligatoria)</Text>
            <Campo value={nota} onChangeText={setNota} editable={!guardandoCorreccion}
              placeholder="Por qué se corrige" multiline estiloCaja={s.modalObservacion} style={s.modalObservacionTexto} />
            <Text style={s.modalAyuda}>Queda en el historial de la orden</Text>
            {guardandoCorreccion && <ActivityIndicator size="large" color={c.primario} />}
            <BotonPrincipal
              texto={guardandoCorreccion ? 'Corrigiendo…' : 'Corregir'}
              deshabilitado={guardandoCorreccion || !nota.trim()}
              onPress={confirmarCorreccion}
            />
            <Pressable disabled={guardandoCorreccion} onPress={() => setCorreccion(null)} style={s.modalCancelar}>
              <Text style={s.modalCancelarTexto}>Cancelar</Text>
            </Pressable>
          </ScrollView>
        </Hoja>
      </Modal>

      <SelectorCamion
        visible={!!selector}
        titulo={selector === 'inicio' ? 'Elegir camión' : 'Cambiar camión'}
        explicacion={
          selector === 'inicio'
            ? 'El camión se elige antes del primer escaneo: así se ve cuánto espacio queda mientras cargas.'
            : selector === 'cierre'
              ? 'Solo si terminaste cargando en otro camión. Se comprueba su capacidad al confirmar.'
              : 'Se rechaza si lo ya cargado no cabe en el camión nuevo.'
        }
        actualId={vehiculo?.id}
        recargar={recargarLista}
        ocupado={eligiendo}
        error={errorSelector}
        onElegir={elegirCamion}
        onCerrar={cerrarSelector}
      />
    </View>
  );
}

const useS = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  centroTitulo: { fontSize: 17, fontWeight: '700', color: c.tinta, marginBottom: 10, textAlign: 'center' },
  error: { color: c.errorTexto, fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 19 },
  errorArriba: { paddingHorizontal: 20, paddingTop: 10 },
  botonCentro: { marginTop: 16 },
  franja: {
    paddingHorizontal: 20, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.borde,
    backgroundColor: c.superficie, gap: 2,
  },
  franjaFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  franjaPunto: { width: 10, height: 10, borderRadius: 5 },
  franjaTexto: { flex: 1, fontSize: 13, fontWeight: '700', color: c.tinta },
  franjaOrden: { fontSize: 12, color: c.tintaSuave, marginLeft: 18 },
  camaraBloque: { height: 190, backgroundColor: c.camara, overflow: 'hidden' },
  mira: {
    position: 'absolute', top: 40, bottom: 60, left: 50, right: 50,
    borderWidth: 2, borderColor: c.camaraMira, borderRadius: 12,
  },
  camaraBarra: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c.camaraBarra,
  },
  camaraTexto: { color: c.sobreOscuro, fontSize: 13, fontWeight: '600' },
  camaraCerrar: { backgroundColor: c.superficie, borderRadius: 10, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  camaraCerrarTexto: { color: c.tinta, fontSize: 13, fontWeight: '700' },
  aviso: { paddingVertical: 12, paddingHorizontal: 20, borderLeftWidth: 5 },
  avisoTexto: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  avisoTitulo: { fontSize: 12, fontWeight: '800', textAlign: 'center', textTransform: 'uppercase', marginBottom: 4 },
  avisoBoton: { marginTop: 10 },
  avisoAcciones: { flexDirection: 'row', gap: 10 },
  entrada: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4, gap: 2 },
  sinCamion: { color: c.tinta, fontSize: 14, fontWeight: '600', textAlign: 'center', marginBottom: 8 },
  filaEscaneo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  campoEscaneo: { flex: 1 },
  botonCamara: {
    width: 48, height: 48, borderRadius: 12, backgroundColor: c.encabezado, borderWidth: 1,
    borderColor: c.encabezadoBorde, alignItems: 'center', justifyContent: 'center',
  },
  lista: { paddingHorizontal: 20, paddingBottom: 20 },
  tarjetas: { gap: 12, paddingTop: 12 },
  sinCamionTarjeta: { borderStyle: 'dashed', gap: 4 },
  sinCamionTitulo: { fontSize: 16, fontWeight: '700', color: c.tinta },
  sinCamionTexto: { fontSize: 13, color: c.tintaSuave },
  productos: { fontSize: 18, fontWeight: '700', color: c.tinta, marginTop: 8 },
  vacio: { textAlign: 'center', color: c.tintaSuave, fontSize: 13, marginTop: 30 },
  guia: { paddingTop: 14, flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  guiaNumero: { fontSize: 14, fontWeight: '700', color: c.tinta },
  guiaDetalle: { fontSize: 13, color: c.tintaSuave, flexShrink: 1 },
  grupo: { fontSize: 12, fontWeight: '700', color: c.tintaSuave, letterSpacing: 0.5, textTransform: 'uppercase', paddingTop: 14, paddingBottom: 8 },
  item: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borde,
    borderRadius: 14, padding: 14, marginBottom: 8, gap: 12,
  },
  itemResaltado: { borderWidth: 2, borderColor: c.primario },
  visto: { width: 28, height: 28, borderRadius: 14, backgroundColor: c.exitoFondo, alignItems: 'center', justifyContent: 'center' },
  producto: { fontSize: 15, fontWeight: '700', color: c.tinta },
  detalle: { fontSize: 12, color: c.tintaSuave, marginTop: 2 },
  itemAcciones: { alignItems: 'flex-end', gap: 6 },
  // 44 px mínimo: se usa de pie, con una mano y a veces con guantes.
  botonIncidencia: { borderWidth: 1, borderColor: c.avisoTexto, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  botonIncidenciaTexto: { color: c.avisoTexto, fontWeight: '700', fontSize: 12 },
  botonCorregir: { borderWidth: 1, borderColor: c.borde, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  botonCorregirTexto: { color: c.tintaSuave, fontWeight: '700', fontSize: 12 },
  deshabilitado: { opacity: 0.45 },
  pie: { borderTopWidth: 1, borderTopColor: c.borde, backgroundColor: c.superficie, paddingHorizontal: 20, paddingTop: 12, gap: 6 },
  pieTexto: { color: c.tintaSuave, fontSize: 12, textAlign: 'center' },
  modalPanel: { gap: 12, paddingBottom: 12 },
  modalTitulo: { color: c.tinta, fontWeight: '700', fontSize: 20 },
  modalProducto: { color: c.tintaSuave, fontSize: 13 },
  modalEtiqueta: { fontWeight: '700', color: c.tinta, fontSize: 14, marginTop: 6 },
  modalTipos: { flexDirection: 'row', gap: 10 },
  modalTipo: { flex: 1, borderWidth: 1, borderColor: c.borde, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalTipoActivo: { backgroundColor: c.primario, borderColor: c.primario },
  modalTipoTexto: { color: c.tinta, fontWeight: '700' },
  modalTipoTextoActivo: { color: c.sobreOscuro },
  modalFoto: { width: '100%', height: 150, backgroundColor: c.fondo, borderRadius: 12 },
  mitad: { flex: 1 },
  modalObservacion: { minHeight: 80, alignItems: 'flex-start' },
  modalObservacionTexto: { textAlignVertical: 'top' },
  modalAyuda: { color: c.tintaSuave, fontSize: 12, marginTop: -6 },
  modalCancelar: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  modalCancelarTexto: { color: c.tintaSuave, fontWeight: '700' },
}));
