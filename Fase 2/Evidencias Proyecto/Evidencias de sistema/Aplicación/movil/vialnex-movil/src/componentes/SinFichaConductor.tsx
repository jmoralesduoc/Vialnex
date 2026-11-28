import { Text } from 'react-native';
import { BotonSecundario, Insignia, Tarjeta } from './Basicos';
import { crearEstilos } from '../tema/tema';

// SIN_PERSONAL: la cuenta tiene rol transporte pero nadie le creó su ficha de operación, y sin ficha
// la API no sabe de qué conductor es la ruta. No es una falla: es una cuenta a medio crear y la persona
// no puede hacer nada salvo avisar. Por eso es una tarjeta tranquila, como «Hoy no tienes ruta
// asignada», y no un error en rojo. Se distingue por el código, nunca por el texto de la API.
export default function SinFichaConductor({
  correo,
  onReintentar,
}: {
  // La cuenta que hay que asociar: es lo primero que va a preguntar administración.
  correo?: string;
  onReintentar: () => void;
}) {
  const s = useS();
  return (
    <Tarjeta estilo={s.tarjeta}>
      <Insignia icono="camion" />
      <Text style={s.titulo}>Tu cuenta todavía no está habilitada para conducir</Text>
      <Text style={s.texto}>Falta que administración complete tu ficha de operación. Avísales y vuelve a entrar.</Text>
      {!!correo && (
        <Text style={s.cuenta}>
          Tu cuenta: <Text style={s.correo}>{correo}</Text>
        </Text>
      )}
      <BotonSecundario texto="Reintentar" icono="recargar" onPress={onReintentar} estilo={s.boton} />
    </Tarjeta>
  );
}

const useS = crearEstilos((c) => ({
  tarjeta: { alignSelf: 'stretch', alignItems: 'center', gap: 10, paddingVertical: 24 },
  titulo: { fontSize: 17, fontWeight: '700', color: c.tinta, textAlign: 'center' },
  texto: { fontSize: 14, color: c.tintaSuave, textAlign: 'center', lineHeight: 20 },
  cuenta: { fontSize: 14, color: c.tintaSuave, textAlign: 'center' },
  correo: { fontWeight: '700', color: c.tinta },
  boton: { alignSelf: 'stretch', marginTop: 8 },
}));
