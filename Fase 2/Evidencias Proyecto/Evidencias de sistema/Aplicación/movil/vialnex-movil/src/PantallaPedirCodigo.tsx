import { useState } from 'react';
import { Text } from 'react-native';
import { ErrorApi, solicitarCodigo } from './usuarios';
import { mensajeDeError } from './api';
import { BotonPrincipal, Campo, Etiqueta } from './componentes/Basicos';
import MarcoClave, { ModoClave } from './componentes/MarcoClave';
import { crearEstilos } from './tema/tema';

export type { ModoClave };

const BAJADA: Record<ModoClave, string> = {
  crear: 'Te enviaremos un código de seis dígitos a tu correo para que crees tu contraseña.',
  recuperar: 'Te enviaremos un código de seis dígitos a tu correo para que elijas una contraseña nueva.',
};

// Misma pantalla para los dos enlaces del login: solo cambia el título.
export default function PantallaPedirCodigo({
  modo,
  emailInicial = '',
  volver,
  onEnviado,
}: {
  modo: ModoClave;
  emailInicial?: string;
  volver: () => void;
  onEnviado: (email: string, mensaje: string) => void;
}) {
  const [email, setEmail] = useState(emailInicial);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const s = useS();

  const enviar = async () => {
    if (cargando) return;
    setError('');
    setCargando(true);
    try {
      // La respuesta es la misma exista o no el correo: no se deduce nada de ella.
      const mensaje = await solicitarCodigo(email);
      onEnviado(email.trim(), mensaje);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <MarcoClave modo={modo} paso={1} bajada={BAJADA[modo]} volver={volver} deshabilitado={cargando}>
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
        onSubmitEditing={enviar}
      />
      <Text style={s.ayuda}>Si no lo ves en unos minutos, revisa la carpeta de spam.</Text>

      {!!error && <Text style={s.error}>{error}</Text>}

      <BotonPrincipal texto="Enviar código →" onPress={enviar} cargando={cargando} estilo={s.boton} />
    </MarcoClave>
  );
}

const useS = crearEstilos((c) => ({
  ayuda: { fontSize: 12, color: c.tintaSuave, marginTop: 8 },
  error: {
    color: c.errorTexto, backgroundColor: c.errorFondo, fontSize: 13, fontWeight: '600',
    marginTop: 14, borderRadius: 10, padding: 10, overflow: 'hidden',
  },
  boton: { marginTop: 24 },
}));
