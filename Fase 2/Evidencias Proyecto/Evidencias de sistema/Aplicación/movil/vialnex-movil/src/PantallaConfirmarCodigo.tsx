import { useState } from 'react';
import { Text, View } from 'react-native';
import { confirmarCodigo, ErrorApi, esCodigoInvalido } from './usuarios';
import { mensajeDeError } from './api';
import { BotonPrincipal, BotonSecundario, Campo, Enlace, Etiqueta } from './componentes/Basicos';
import MarcoClave, { ModoClave } from './componentes/MarcoClave';
import { crearEstilos } from './tema/tema';

export default function PantallaConfirmarCodigo({
  modo,
  email,
  mensaje,
  volver,
  pedirOtro,
  onListo,
}: {
  modo: ModoClave;
  email: string;
  // Respuesta de /v2/auth/clave/solicitar, mostrada tal cual.
  mensaje: string;
  volver: () => void;
  pedirOtro: () => void;
  onListo: (mensaje: string) => void;
}) {
  const [codigo, setCodigo] = useState('');
  const [clave, setClave] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState('');
  // CODIGO_INVALIDO: este código ya no sirve, se destaca «Pedir otro código».
  const [codigoMuerto, setCodigoMuerto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const s = useS();
  // Código y contraseña van en la misma pantalla: el paso marcado sigue a lo que se está llenando.
  const paso = codigo.length < 6 ? 2 : 3;

  const guardar = async () => {
    if (cargando) return;
    setError('');
    setCodigoMuerto(false);
    setCargando(true);
    try {
      onListo(await confirmarCodigo(email, codigo, clave, confirmar));
    } catch (e) {
      // El mensaje de la API se muestra tal cual, sin interpretarlo.
      setError(mensajeDeError(e));
      setCodigoMuerto(esCodigoInvalido(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <MarcoClave
      modo={modo}
      paso={paso}
      bajada={<>Escribe el código de seis dígitos que llegó a <Text style={s.correo}>{email}</Text> y tu contraseña nueva.</>}
      volver={volver}
      deshabilitado={cargando}
    >
      {!!mensaje && <Text style={s.info}>{mensaje}</Text>}
      <Text style={s.pista}>El código vence en 15 minutos y se anula después de 5 intentos fallidos.</Text>

      <Etiqueta texto="Código" estilo={s.separado} />
      <Campo
        style={s.campoCodigo}
        value={codigo}
        onChangeText={(t) => setCodigo(t.replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        editable={!cargando}
        placeholder="000000"
      />

      <Etiqueta texto="Contraseña nueva" estilo={s.separado} />
      <Campo
        icono="candado"
        secreto
        value={clave}
        onChangeText={setClave}
        autoCapitalize="none"
        editable={!cargando}
        placeholder="••••••••"
      />
      <Text style={s.pista}>De 8 a 72 caracteres, con al menos una letra y un número.</Text>

      <Etiqueta texto="Repetir contraseña nueva" estilo={s.separado} />
      <Campo
        icono="candado"
        secreto
        value={confirmar}
        onChangeText={setConfirmar}
        autoCapitalize="none"
        editable={!cargando}
        placeholder="••••••••"
        onSubmitEditing={guardar}
      />

      {!!error && <Text style={s.error}>{error}</Text>}

      {codigoMuerto && (
        <BotonSecundario texto="Pedir otro código" onPress={pedirOtro} deshabilitado={cargando} estilo={s.destacado} />
      )}

      <BotonPrincipal texto="Guardar contraseña" onPress={guardar} cargando={cargando} estilo={s.boton} />

      {!codigoMuerto && (
        <View style={s.centrado}>
          <Enlace texto="Pedir otro código" onPress={pedirOtro} deshabilitado={cargando} />
        </View>
      )}
      {/* Al cuarto pedido en una hora la API responde igual pero no envía nada. */}
      <Text style={[s.pista, { textAlign: 'center' }]}>
        Máximo 3 códigos por hora. Pasado ese límite no llega un correo nuevo: usa el último que recibiste.
      </Text>
    </MarcoClave>
  );
}

const useS = crearEstilos((c) => ({
  correo: { color: c.tinta, fontWeight: '700' },
  info: {
    fontSize: 13, color: c.tinta, lineHeight: 19, backgroundColor: c.exitoFondo,
    borderRadius: 10, padding: 12, overflow: 'hidden',
  },
  pista: { fontSize: 12, color: c.tintaSuave, marginTop: 8 },
  separado: { marginTop: 16 },
  campoCodigo: { fontSize: 22, letterSpacing: 8, fontWeight: '700', textAlign: 'center' },
  error: {
    color: c.errorTexto, backgroundColor: c.errorFondo, fontSize: 13, fontWeight: '600',
    marginTop: 14, borderRadius: 10, padding: 10, overflow: 'hidden',
  },
  destacado: { marginTop: 14 },
  boton: { marginTop: 24 },
  centrado: { alignItems: 'center', marginTop: 8 },
}));
