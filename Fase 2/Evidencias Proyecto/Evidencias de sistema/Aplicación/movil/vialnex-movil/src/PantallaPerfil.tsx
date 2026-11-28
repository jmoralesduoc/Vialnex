import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BotonPrincipal, Campo, Etiqueta, Tarjeta } from './componentes/Basicos';
import Encabezado from './componentes/Encabezado';
import { crearEstilos, useTema } from './tema/tema';
import { AppNavegacion, guardarPreferencia, leerPreferencia, NOMBRE_APP } from './navegacion';
import { cambiarClave, ErrorApi, MisDatos, misDatos, Usuario } from './usuarios';
import { mensajeDeError } from './api';

function fecha(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const s = useS();
  return (
    <View style={s.dato}>
      <Text style={s.datoEtiqueta}>{etiqueta}</Text>
      <Text style={s.datoValor}>{valor}</Text>
    </View>
  );
}

export default function PantallaPerfil({
  sesion,
  volver,
  onClaveCambiada,
}: {
  sesion: Usuario;
  volver: () => void;
  // El token queda invalidado al cambiar la contraseña: App cierra la sesión y vuelve al login.
  onClaveCambiada: (mensaje?: string) => void;
}) {
  const [datos, setDatos] = useState<MisDatos | null>(null);
  const [errorDatos, setErrorDatos] = useState('');

  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const enviandoClave = useRef(false);
  // App de navegación recordada en este teléfono. null: preguntar en el próximo toque.
  const [appNav, setAppNav] = useState<AppNavegacion | null>(null);
  const { c } = useTema();
  const s = useS();

  useEffect(() => {
    leerPreferencia().then(setAppNav);
  }, []);

  useEffect(() => {
    let vivo = true;
    misDatos()
      .then((d) => vivo && setDatos(d))
      .catch((e) => vivo && setErrorDatos(mensajeDeError(e)));
    return () => {
      vivo = false;
    };
  }, []);

  const guardar = async () => {
    // Candado con ref, como en el escaneo: el estado de React no alcanza para dos toques dentro del
    // mismo cuadro. Un segundo PATCH saldría con el token que el primero ya invalidó (401) y la
    // persona vería «sesión caída» aunque la contraseña sí cambió.
    if (enviandoClave.current) return;
    enviandoClave.current = true;
    setError('');
    setGuardando(true);
    try {
      const mensaje = await cambiarClave(sesion.id, actual, nueva, confirmar);
      // La sesión se cierra: el candado queda tomado a propósito.
      onClaveCambiada(mensaje);
    } catch (e) {
      setError(mensajeDeError(e));
      setGuardando(false);
      enviandoClave.current = false;
    }
  };

  return (
    <SafeAreaView style={s.pantalla} edges={['bottom']}>
      <Encabezado volver={{ texto: 'Volver', onPress: volver }} titulo="Mi cuenta" contexto={sesion.email} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={s.cuerpo} keyboardShouldPersistTaps="handled">
          <Text style={s.seccion}>Mis datos</Text>

          {!datos && !errorDatos && (
            <Tarjeta estilo={s.tarjeta}>
              <ActivityIndicator color={c.primario} />
            </Tarjeta>
          )}

          {!!errorDatos && (
            <Tarjeta estilo={s.tarjeta}>
              <Text style={s.error}>{errorDatos}</Text>
            </Tarjeta>
          )}

          {!!datos && (
            <Tarjeta estilo={s.tarjeta}>
              <Dato etiqueta="Nombre" valor={datos.nombre} />
              <Dato etiqueta="RUT" valor={datos.rut || 'Sin registrar'} />
              <Dato etiqueta="Correo" valor={datos.email} />
              <Dato etiqueta="Teléfono" valor={datos.telefono || 'Sin registrar'} />
              <Dato etiqueta="Perfil móvil" valor={sesion.rolMovil} />
              <Dato etiqueta="Roles" valor={datos.roles.join(', ')} />
              <Dato etiqueta="Estado" valor={datos.activo ? 'Activo' : 'Desactivado'} />
              <Dato etiqueta="Acceso móvil" valor={datos.movil ? 'Habilitado' : 'No habilitado'} />
              <Dato etiqueta="Creado" valor={fecha(datos.creado_en)} />
            </Tarjeta>
          )}

          {/* Solo a quien recorre rutas. Sin perfil propio (perfil null) también puede elegir transporte. */}
          {sesion.perfil !== 'bodega' && (
            <>
              <Text style={s.seccion}>Navegación</Text>
              <Tarjeta estilo={s.tarjeta}>
                <Text style={s.etiqueta}>Al tocar la dirección de una parada, abrir</Text>
                <View style={s.opcionesNav}>
                  {([['google', NOMBRE_APP.google], ['waze', NOMBRE_APP.waze], [null, 'Preguntar']] as const).map(
                    ([app, texto]) => {
                      const activa = appNav === app;
                      return (
                        <Pressable
                          key={texto}
                          onPress={() => {
                            setAppNav(app);
                            guardarPreferencia(app);
                          }}
                          style={[s.opcionNav, activa && s.opcionNavActiva]}
                        >
                          <Text style={[s.opcionNavTexto, activa && { color: c.sobreOscuro }]}>{texto}</Text>
                        </Pressable>
                      );
                    }
                  )}
                </View>
              </Tarjeta>
            </>
          )}

          <Text style={s.seccion}>Cambiar contraseña</Text>
          <Tarjeta estilo={s.tarjeta}>
            <Etiqueta texto="Contraseña actual" />
            <Campo
              icono="candado"
              secreto
              value={actual}
              onChangeText={setActual}
              autoCapitalize="none"
              editable={!guardando}
              placeholder="••••••••"
            />

            <Etiqueta texto="Nueva contraseña" estilo={s.separado} />
            <Campo
              icono="candado"
              secreto
              value={nueva}
              onChangeText={setNueva}
              autoCapitalize="none"
              editable={!guardando}
              placeholder="••••••••"
            />
            <Text style={s.pista}>De 8 a 72 caracteres, con al menos una letra y un número.</Text>

            <Etiqueta texto="Repetir nueva contraseña" estilo={s.separado} />
            <Campo
              icono="candado"
              secreto
              value={confirmar}
              onChangeText={setConfirmar}
              autoCapitalize="none"
              editable={!guardando}
              placeholder="••••••••"
              onSubmitEditing={guardar}
            />

            {!!error && <Text style={s.error}>{error}</Text>}
            <Text style={s.pista}>Al cambiarla se cerrará tu sesión y tendrás que ingresar de nuevo.</Text>

            <BotonPrincipal texto="Guardar contraseña" onPress={guardar} cargando={guardando} estilo={s.boton} />
          </Tarjeta>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useS = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  cuerpo: { padding: 20, paddingBottom: 40 },
  seccion: { fontSize: 12, fontWeight: '700', color: c.tintaSuave, marginTop: 8, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  tarjeta: { marginBottom: 20 },
  dato: { marginBottom: 14 },
  datoEtiqueta: { fontSize: 12, color: c.tintaSuave, marginBottom: 3 },
  datoValor: { fontSize: 15, color: c.tinta, fontWeight: '600' },
  etiqueta: { fontSize: 13, color: c.tintaSuave, marginBottom: 8 },
  separado: { marginTop: 14 },
  pista: { fontSize: 12, color: c.tintaSuave, marginTop: 6 },
  opcionesNav: { flexDirection: 'row', gap: 8, marginTop: 4 },
  opcionNav: { flex: 1, borderWidth: 1, borderColor: c.borde, borderRadius: 12, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  opcionNavActiva: { backgroundColor: c.primario, borderColor: c.primario },
  opcionNavTexto: { color: c.tinta, fontWeight: '700', fontSize: 13 },
  error: { color: c.errorTexto, fontSize: 13, marginTop: 14, fontWeight: '600' },
  boton: { marginTop: 20 },
}));
