import { useEffect, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { avisar } from './src/dialogo';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BotonPrincipal } from './src/componentes/Basicos';
import Encabezado, { Logo } from './src/componentes/Encabezado';
import MenuUsuario, { OpcionMenu } from './src/componentes/MenuUsuario';
import { fechaLarga } from './src/formato';
import { crearEstilos, ProveedorTema, useTema } from './src/tema/tema';
import { alExpirarSesion, borrarSesion, cargarSesion } from './src/api';
import ListaOrdenes from './src/ListaOrdenes';
import PantallaCarga from './src/PantallaCarga';
import PantallaConfirmarCodigo from './src/PantallaConfirmarCodigo';
import PantallaLogin from './src/PantallaLogin';
import PantallaPedirCodigo, { ModoClave } from './src/PantallaPedirCodigo';
import PantallaPerfil from './src/PantallaPerfil';
import { olvidarMotivos } from './src/motivos';
import PantallaParada from './src/PantallaParada';
import PantallaRuta from './src/PantallaRuta';
import PantallaRutasCerradas from './src/PantallaRutasCerradas';
import { misDatos, Perfil, Usuario } from './src/usuarios';

// Pantallas sin sesión: login y el flujo para crear o recuperar la contraseña.
type Acceso =
  | { pantalla: 'login'; email?: string; aviso?: string; exito?: string }
  | { pantalla: 'pedir'; modo: ModoClave; email: string }
  | { pantalla: 'confirmar'; modo: ModoClave; email: string; mensaje: string };

export default function App() {
  return (
    <SafeAreaProvider>
      <ProveedorTema>
        <Pantallas />
      </ProveedorTema>
    </SafeAreaProvider>
  );
}

function Pantallas() {
  const { c } = useTema();
  const s = useS();
  // Código de la orden abierta: es lo que el bodeguero tiene impreso en el papel.
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const [sesion, setSesion] = useState<Usuario | null>(null);
  const [restaurando, setRestaurando] = useState(true);
  const [verPerfil, setVerPerfil] = useState(false);
  const [acceso, setAcceso] = useState<Acceso>({ pantalla: 'login' });
  // Solo para quien entra sin perfil (perfil: null): la pantalla que eligió. Dura lo que la sesión.
  const [perfilElegido, setPerfilElegido] = useState<Perfil | null>(null);
  // Parada abierta por el conductor. editable: ruta en curso y parada sin entrega.
  const [parada, setParada] = useState<{ id: number; editable: boolean; resuelta?: boolean } | null>(null);
  // Reporte de rutas cerradas del conductor.
  const [verCerradas, setVerCerradas] = useState(false);

  const elegirVista = (perfil: Perfil | null) => {
    setSeleccionada(null);
    setParada(null);
    setVerCerradas(false);
    setPerfilElegido(perfil);
  };

  // Vuelve al login. aviso: mensaje de error; exito: mensaje de confirmación.
  const irAlLogin = (datos: Omit<Extract<Acceso, { pantalla: 'login' }>, 'pantalla'> = {}) => {
    setSeleccionada(null);
    setParada(null);
    setVerCerradas(false);
    setPerfilElegido(null);
    // Los motivos se guardan mientras dura la sesión.
    olvidarMotivos();
    setVerPerfil(false);
    setSesion(null);
    setAcceso({ pantalla: 'login', ...datos });
  };

  useEffect(() => {
    // Sesión muerta (contraseña cambiada en otro equipo, cuenta desactivada): login con el mensaje de la API.
    const quitar = alExpirarSesion((mensaje) => irAlLogin({ aviso: mensaje, email: sesion?.email }));
    return quitar;
  }, [sesion]);

  useEffect(() => {
    cargarSesion()
      .then((u) => {
        setSesion(u);
        // Si el token ya no sirve, el 401 lo maneja el cliente HTTP y vuelve al login.
        if (u) misDatos().catch(() => {});
      })
      .finally(() => setRestaurando(false));
  }, []);

  const cerrarSesion = () => {
    irAlLogin({ email: sesion?.email });
    borrarSesion();
  };

  const confirmarSalida = () => {
    avisar(
      'Cerrar sesión',
      '¿Seguro que quieres salir de la aplicación?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Salir', style: 'destructive', onPress: cerrarSesion },
      ],
      { cancelable: true }
    );
  };

  const contenido = () => {
    // 0. Leyendo la sesión guardada
    if (restaurando) {
      return (
        <View style={[s.pantalla, s.vacio]}>
          <ActivityIndicator color={c.primario} size="large" />
        </View>
      );
    }

    // 1. Sin sesión: login, pedir código o confirmar código
    if (!sesion) {
      if (acceso.pantalla === 'pedir') {
        return (
          <PantallaPedirCodigo
            modo={acceso.modo}
            emailInicial={acceso.email}
            volver={() => setAcceso({ pantalla: 'login', email: acceso.email })}
            onEnviado={(email, mensaje) =>
              setAcceso({ pantalla: 'confirmar', modo: acceso.modo, email, mensaje })
            }
          />
        );
      }
      if (acceso.pantalla === 'confirmar') {
        return (
          <PantallaConfirmarCodigo
            modo={acceso.modo}
            email={acceso.email}
            mensaje={acceso.mensaje}
            volver={() => setAcceso({ pantalla: 'login', email: acceso.email })}
            pedirOtro={() => setAcceso({ pantalla: 'pedir', modo: acceso.modo, email: acceso.email })}
            onListo={(mensaje) => setAcceso({ pantalla: 'login', email: acceso.email, exito: mensaje })}
          />
        );
      }
      return (
        <PantallaLogin
          // Se vuelve a montar con cada llegada al login para tomar el correo y los mensajes nuevos.
          key={`${acceso.email}|${acceso.aviso}|${acceso.exito}`}
          emailInicial={acceso.email}
          aviso={acceso.aviso}
          exito={acceso.exito}
          onEntrar={(u) => {
            setAcceso({ pantalla: 'login' });
            setSesion(u);
          }}
          onPedirCodigo={(modo, email) => setAcceso({ pantalla: 'pedir', modo, email })}
        />
      );
    }

    // 2. Mi cuenta: datos del usuario y cambio de contraseña
    if (verPerfil) {
      return (
        <PantallaPerfil
          sesion={sesion}
          volver={() => setVerPerfil(false)}
          onClaveCambiada={(mensaje) => {
            // El token quedó invalidado: borrar la sesión y volver al login.
            borrarSesion();
            irAlLogin({
              email: sesion.email,
              exito: mensaje ?? 'Contraseña cambiada. Vuelve a iniciar sesión.',
            });
          }}
        />
      );
    }

    // 3. La pantalla de inicio la decide `perfil`, que viene de la base, no el nombre del rol.
    // Sin perfil (un administrador, por ejemplo) no hay pantalla propia: elige en cuál trabajar.
    const sinPerfilPropio = sesion.perfil == null;
    const vista = sesion.perfil ?? perfilElegido;

    // Cabecera común: logo, tema y la ficha del usuario con su menú.
    // Quien no tiene perfil propio puede volver a elegir desde el menú.
    const opciones: OpcionMenu[] = [
      ...(vista === 'transporte' ? [{ texto: 'Rutas cerradas', onPress: () => setVerCerradas(true) }] : []),
      ...(sinPerfilPropio && vista ? [{ texto: 'Cambiar de pantalla', onPress: () => elegirVista(null) }] : []),
      { texto: 'Mi cuenta', onPress: () => setVerPerfil(true) },
      { texto: 'Cerrar sesión', onPress: confirmarSalida, peligro: true },
    ];
    const cabecera = (titulo: string, contexto: string) => (
      <Encabezado
        izquierda={<Logo />}
        acciones={<MenuUsuario nombre={sesion.nombre} opciones={opciones} />}
        titulo={titulo}
        contexto={contexto}
      />
    );
    const hoy = fechaLarga();

    // 4. Sin perfil propio y sin elegir todavía
    if (!vista) {
      return (
        <SafeAreaView style={s.pantalla} edges={['bottom']}>
          {cabecera('¿Dónde vas a trabajar?', `${sesion.nombre} · ${hoy}`)}
          <View style={s.opciones}>
            <Pressable style={({ pressed }) => [s.opcion, pressed && s.opcionPresionada]} onPress={() => elegirVista('bodega')}>
              <Text style={s.opcionTitulo}>Bodega</Text>
              <Text style={s.opcionTexto}>Cargar las órdenes en el camión</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [s.opcion, pressed && s.opcionPresionada]} onPress={() => elegirVista('transporte')}>
              <Text style={s.opcionTitulo}>Transporte</Text>
              <Text style={s.opcionTexto}>Recorrer la ruta y registrar las entregas</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      );
    }

    // 5. Transporte: el reporte de rutas cerradas, una parada abierta, o la ruta del día
    if (vista === 'transporte' && verCerradas) {
      return <PantallaRutasCerradas volver={() => setVerCerradas(false)} correo={sesion.email} />;
    }
    if (vista === 'transporte' && parada) {
      return (
        <PantallaParada
          id={parada.id}
          editable={parada.editable}
          resuelta={parada.resuelta}
          volver={() => setParada(null)}
        />
      );
    }
    if (vista === 'transporte') {
      return (
        <SafeAreaView style={s.pantalla} edges={['bottom']}>
          {/* Se vuelve a montar al volver de una parada, así la ruta se recarga con la entrega nueva. */}
          <PantallaRuta
            encabezado={(titulo, contexto) =>
              cabecera(titulo ?? 'Mi ruta', contexto ?? `${sesion.nombre} · Transporte · ${hoy}`)
            }
            onAbrirParada={(id, editable, resuelta) => setParada({ id, editable, resuelta })}
            onVerCerradas={() => setVerCerradas(true)}
            correo={sesion.email}
          />
        </SafeAreaView>
      );
    }

    // 6. Perfil que esta versión no conoce: error visible en vez de abrir bodega por descarte.
    if (vista !== 'bodega') {
      return (
        <SafeAreaView style={s.pantalla} edges={['bottom']}>
          <Encabezado izquierda={<Logo />} />
          <View style={s.vacio}>
            <Text style={s.vacioTitulo}>Perfil no soportado</Text>
            <Text style={s.vacioTexto}>
              El perfil «{vista}» no está soportado por esta versión de la aplicación.
            </Text>
            <BotonPrincipal texto="Volver al inicio de sesión" onPress={cerrarSesion} estilo={s.botonVolver} />
          </View>
        </SafeAreaView>
      );
    }

    // 7. Bodeguero con una orden abierta
    if (seleccionada) {
      // key: otra orden es otra pantalla, sin arrastrar capacidad, avisos ni camión de la anterior.
      return <PantallaCarga key={seleccionada} codigo={seleccionada} volver={() => setSeleccionada(null)} />;
    }

    // 8. Bodeguero: cola de órdenes
    return (
      <SafeAreaView style={s.pantalla} edges={['bottom']}>
        {cabecera(`Hola, ${sesion.nombre.split(' ')[0]}`, `Bodega · ${hoy}`)}

        {/* Se vuelve a montar al volver de una orden, así la lista se recarga con el avance nuevo. */}
        <ListaOrdenes onAbrir={setSeleccionada} />
      </SafeAreaView>
    );
  };

  return contenido();
}

const useS = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  opciones: { padding: 20, gap: 12 },
  opcion: {
    backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borde, borderRadius: 14,
    padding: 16, minHeight: 72, justifyContent: 'center',
  },
  opcionPresionada: { borderColor: c.primario },
  opcionTitulo: { fontSize: 17, fontWeight: '700', color: c.tinta },
  opcionTexto: { fontSize: 13, color: c.tintaSuave, marginTop: 4 },
  vacio: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  vacioTitulo: { fontSize: 17, fontWeight: '700', color: c.tinta, marginBottom: 10 },
  vacioTexto: { fontSize: 13, color: c.tintaSuave, textAlign: 'center', lineHeight: 20 },
  botonVolver: { marginTop: 24 },
}));
