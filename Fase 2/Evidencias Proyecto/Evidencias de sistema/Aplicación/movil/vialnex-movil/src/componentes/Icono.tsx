import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Iconos de trazo dibujados con react-native-svg, que ya está en el proyecto: sin bibliotecas nuevas.
export type NombreIcono =
  | 'sol' | 'luna' | 'sonido' | 'silencio' | 'escanear' | 'camion' | 'correo' | 'candado'
  | 'candadoAbierto' | 'llave' | 'ojo' | 'ojoCerrado' | 'recargar' | 'visto' | 'abajo' | 'mapa';

export default function Icono({ nombre, color, tamano = 20 }: { nombre: NombreIcono; color: string; tamano?: number }) {
  const t = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 24 24">
      {nombre === 'sol' && (
        <>
          <Circle cx={12} cy={12} r={4.5} {...t} />
          <Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" {...t} />
        </>
      )}
      {nombre === 'luna' && <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" {...t} />}
      {nombre === 'sonido' && (
        <>
          <Path d="M11 5 6 9H2v6h4l5 4V5z" {...t} />
          <Path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" {...t} />
        </>
      )}
      {nombre === 'silencio' && (
        <>
          <Path d="M11 5 6 9H2v6h4l5 4V5z" {...t} />
          <Path d="M23 9l-6 6M17 9l6 6" {...t} />
        </>
      )}
      {nombre === 'escanear' && (
        <Path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10.5 8v8M14 8v8M17 8v8" {...t} />
      )}
      {nombre === 'camion' && (
        <>
          <Path d="M1 4h14v12H1zM15 8h4l3 3v5h-7z" {...t} />
          <Circle cx={5.5} cy={18.5} r={2} {...t} />
          <Circle cx={18.5} cy={18.5} r={2} {...t} />
        </>
      )}
      {nombre === 'correo' && (
        <>
          <Rect x={2} y={4} width={20} height={16} rx={2} {...t} />
          <Path d="m22 6-10 7L2 6" {...t} />
        </>
      )}
      {nombre === 'candado' && (
        <>
          <Rect x={4} y={11} width={16} height={10} rx={2} {...t} />
          <Path d="M8 11V7a4 4 0 0 1 8 0v4" {...t} />
        </>
      )}
      {nombre === 'candadoAbierto' && (
        <>
          <Rect x={4} y={11} width={16} height={10} rx={2} {...t} />
          <Path d="M8 11V7a4 4 0 0 1 7.8-1.2" {...t} />
        </>
      )}
      {nombre === 'llave' && (
        <>
          <Circle cx={7.5} cy={15.5} r={4.5} {...t} />
          <Path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2 2" {...t} />
        </>
      )}
      {nombre === 'ojo' && (
        <>
          <Path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" {...t} />
          <Circle cx={12} cy={12} r={3} {...t} />
        </>
      )}
      {nombre === 'ojoCerrado' && (
        <Path d="M17.9 17.9A10 10 0 0 1 12 19c-7 0-11-7-11-7a18 18 0 0 1 5.1-5.9M9.9 5.2A9 9 0 0 1 12 5c7 0 11 7 11 7a18 18 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M1 1l22 22" {...t} />
      )}
      {nombre === 'recargar' && <Path d="M23 4v6h-6M20.5 15A9 9 0 1 1 18.4 5.6L23 10" {...t} />}
      {nombre === 'visto' && <Path d="M20 6 9 17l-5-5" {...t} />}
      {nombre === 'abajo' && <Path d="m6 9 6 6 6-6" {...t} />}
      {nombre === 'mapa' && (
        <>
          <Path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" {...t} />
          <Circle cx={12} cy={10} r={3} {...t} />
        </>
      )}
    </Svg>
  );
}
