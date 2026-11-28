import { useState } from 'react';
import { View, Text, Pressable, KeyboardAvoidingView, Platform, StatusBar, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BotonPrincipal, BotonSecundario, Campo, Enlace, Etiqueta, PieAcceso } from './componentes/Basicos';
import { BotonTema, Logo } from './componentes/Encabezado';
import Icono from './componentes/Icono';
import { crearEstilos, useTema } from './tema/tema';
import { autenticar, ErrorApi, esSinContrasena, Usuario } from './usuarios';
import { mensajeDeError } from './api';

export default function PantallaLogin({
  onEntrar,
  onPedirCodigo,
  aviso = '',
  exito = '',
  emailInicial = '',
}: {
  onEntrar: (u: Usuario) => void;
  // Lleva a la pantalla de pedir código, con el correo que ya se escribió.
  onPedirCodigo: (modo: 'crear' | 'recuperar', email: string) => void;
  aviso?: string;
  exito?: string;
  emailInicial?: string;
}) {
  const [email, setEmail] = useState(emailInicial);
  const [clave, setClave] = useState('');
  const [error, setError] = useState(aviso);
  const [ok, setOk] = useState(exito);
  // 401 de quien todavía no crea su contraseña: se destaca el enlace para crearla.
  const [sinContrasena, setSinContrasena] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [recordar, setRecordar] = useState(true);
  const insets = useSafeAreaInsets();
  const { c } = useTema();
  const s = useS();

  const entrar = async () => {
    if (cargando) return;
    setError('');
    setOk('');
    setSinContrasena(false);
    setCargando(true);
    try {
      const u = await autenticar(email, clave, recordar);
      onEntrar(u);
    } catch (e) {
      // El mensaje de la API se muestra tal cual: está redactado para que el usuario sepa qué hacer.
      // Salvo el tiempo agotado: el texto general («puede que sí haya quedado registrado») es para
      // escanear o entregar; entrar no registra nada y repetir no hace daño.
      setError(
        e instanceof ErrorApi && e.sinRespuesta === 'tiempo'
          ? 'El servidor no respondió a tiempo. Vuelve a intentar en unos segundos.'
          : mensajeDeError(e)
      );
      setSinContrasena(esSinContrasena(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={s.pantalla}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" />

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 16 }} keyboardShouldPersistTaps="handled">
        <View style={[s.header, { paddingTop: insets.top + 40 }]}>
          <View style={[s.tema, { top: insets.top + 6 }]}>
            <BotonTema />
          </View>
          <Logo tamano={34} />
          <Text style={s.lema}>Gestión de operaciones de distribución</Text>
        </View>

        <View style={s.cuerpo}>
          <Text style={s.titulo}>Bienvenido</Text>
          <Text style={s.sub}>Ingresa con tu cuenta de operación</Text>

          <Etiqueta texto="Correo" />
          <Campo
            icono="correo"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            editable={!cargando}
            placeholder="nombre@empresa.cl"
          />

          <View style={s.filaClave}>
            <Etiqueta texto="Contraseña" />
            <Enlace
              texto="¿La olvidaste?"
              onPress={() => onPedirCodigo('recuperar', email)}
              deshabilitado={cargando}
              estilo={s.olvido}
            />
          </View>
          <Campo
            icono="candado"
            secreto
            value={clave}
            onChangeText={setClave}
            editable={!cargando}
            placeholder="••••••••"
            autoCapitalize="none"
            onSubmitEditing={entrar}
          />

          <Pressable
            onPress={() => setRecordar((r) => !r)}
            disabled={cargando}
            style={s.filaRecordar}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: recordar }}
          >
            <View style={[s.casilla, recordar && s.casillaMarcada]}>
              {recordar && <Icono nombre="visto" color={c.sobreOscuro} tamano={14} />}
            </View>
            <Text style={s.recordar}>Recordar este dispositivo</Text>
          </Pressable>

          {!!ok && <Text style={[s.mensaje, s.ok]}>{ok}</Text>}
          {!!error && <Text style={[s.mensaje, s.error]}>{error}</Text>}

          {sinContrasena && (
            <BotonSecundario
              texto="Crear mi contraseña"
              icono="llave"
              onPress={() => onPedirCodigo('crear', email)}
              deshabilitado={cargando}
              estilo={s.destacado}
            />
          )}

          <BotonPrincipal texto="Ingresar" onPress={entrar} cargando={cargando} estilo={s.boton} />

          {!sinContrasena && (
            <View style={s.primeraVez}>
              <Text style={s.primeraVezTexto}>¿Primera vez? </Text>
              <Enlace texto="Crear mi contraseña" onPress={() => onPedirCodigo('crear', email)} deshabilitado={cargando} />
            </View>
          )}

          <PieAcceso />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useS = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  header: {
    backgroundColor: c.encabezado, paddingHorizontal: 24, paddingBottom: 36,
    borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  tema: { position: 'absolute', right: 12 },
  lema: { color: c.sobreOscuroSuave, fontSize: 13, marginTop: 6 },
  cuerpo: { padding: 24 },
  titulo: { fontSize: 28, fontWeight: '700', color: c.tinta, marginTop: 4 },
  sub: { fontSize: 14, color: c.tintaSuave, marginTop: 4, marginBottom: 24 },
  filaClave: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  olvido: { minHeight: 44 },
  filaRecordar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginTop: 8, alignSelf: 'flex-start' },
  casilla: {
    width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: c.borde,
    backgroundColor: c.superficie, alignItems: 'center', justifyContent: 'center',
  },
  casillaMarcada: { backgroundColor: c.primario, borderColor: c.primario },
  recordar: { fontSize: 14, color: c.tinta },
  mensaje: { fontSize: 13, marginTop: 14, fontWeight: '600', borderRadius: 10, padding: 10, overflow: 'hidden' },
  error: { color: c.errorTexto, backgroundColor: c.errorFondo },
  ok: { color: c.exitoTexto, backgroundColor: c.exitoFondo },
  destacado: { marginTop: 14 },
  boton: { marginTop: 24 },
  primeraVez: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: 12 },
  primeraVezTexto: { fontSize: 14, color: c.tintaSuave },
}));
