import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { ImageStyle, StyleSheet, TextStyle, useColorScheme, ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colores, Esquema, PALETAS } from './colores';

// Preferencia del teléfono, no de la sesión: sobrevive al cerrar sesión y al cerrar la app.
// Sin elección guardada manda la del sistema; la elección del usuario manda sobre esa.
const CLAVE_TEMA = 'tema_elegido';

type ValorTema = { esquema: Esquema; c: Colores; alternar: () => void };

const ContextoTema = createContext<ValorTema>({ esquema: 'claro', c: PALETAS.claro, alternar: () => {} });

export function ProveedorTema({ children }: { children: ReactNode }) {
  const sistema = useColorScheme();
  const [elegido, setElegido] = useState<Esquema | null>(null);
  // Hasta leer la elección no se dibuja nada: así no aparece un tema y salta al otro.
  const [leido, setLeido] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(CLAVE_TEMA)
      .then((v) => {
        if (v === 'claro' || v === 'oscuro') setElegido(v);
      })
      .catch(() => {})
      .finally(() => setLeido(true));
  }, []);

  const esquema: Esquema = elegido ?? (sistema === 'dark' ? 'oscuro' : 'claro');

  const alternar = () => {
    const nuevo: Esquema = esquema === 'oscuro' ? 'claro' : 'oscuro';
    setElegido(nuevo);
    AsyncStorage.setItem(CLAVE_TEMA, nuevo).catch(() => {});
  };

  if (!leido) return null;
  return (
    <ContextoTema.Provider value={{ esquema, c: PALETAS[esquema], alternar }}>{children}</ContextoTema.Provider>
  );
}

export const useTema = () => useContext(ContextoTema);

// Estilos que dependen del tema. Se arman una vez por tema y se reutilizan:
//   const useS = crearEstilos((c) => ({ titulo: { color: c.tinta } }));
//   ... const s = useS();
// La restricción por clave es la que deja 'row' como 'row' y no como string. React Native 0.88
// quitó StyleSheet.NamedStyles, que era exactamente esto.
type Estilos<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function crearEstilos<T extends Estilos<T>>(armar: (c: Colores) => T) {
  const hechos: Partial<Record<Esquema, T>> = {};
  return function useEstilos(): T {
    const { esquema, c } = useTema();
    return (hechos[esquema] ??= StyleSheet.create(armar(c)) as T);
  };
}
