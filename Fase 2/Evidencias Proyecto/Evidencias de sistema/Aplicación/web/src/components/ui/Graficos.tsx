import { useState, type ReactNode } from "react";

/**
 * Gráficos del dashboard dibujados con SVG y Tailwind, sin librerías. Los colores salen de las variables
 * del tema (`var(--color-…)`), así que el modo oscuro usa sus propios tonos sin tocar nada acá.
 */

const porcentaje = (valor: number, tope: number) => (tope > 0 ? Math.min(100, Math.max(0, (valor / tope) * 100)) : 0);

interface AnilloProps {
  valor: number;
  tope: number;
  /** Diámetro en px. */
  tamano?: number;
  grosor?: number;
  /** Lo que va al centro; por defecto, el porcentaje. */
  centro?: ReactNode;
  /** Texto para lectores de pantalla y para el globo al pasar el mouse. */
  descripcion: string;
  color?: string;
}

/** Avance de una cantidad sobre su total, como arco que se llena en el sentido del reloj desde arriba. */
export function Anillo({ valor, tope, tamano = 88, grosor = 8, centro, descripcion, color = "var(--color-primary)" }: AnilloProps) {
  const radio = (tamano - grosor) / 2;
  const largo = 2 * Math.PI * radio;
  const lleno = (porcentaje(valor, tope) / 100) * largo;
  return (
    <div className="relative shrink-0" style={{ width: tamano, height: tamano }} title={descripcion} role="img" aria-label={descripcion}>
      <svg width={tamano} height={tamano} className="-rotate-90">
        <circle cx={tamano / 2} cy={tamano / 2} r={radio} fill="none" stroke="var(--color-border)" strokeOpacity={0.6} strokeWidth={grosor} />
        {lleno > 0 ? (
          <circle
            cx={tamano / 2}
            cy={tamano / 2}
            r={radio}
            fill="none"
            stroke={color}
            strokeWidth={grosor}
            strokeLinecap="round"
            strokeDasharray={`${lleno} ${largo}`}
            className="transition-[stroke-dasharray] duration-700 ease-out"
            style={{ filter: `drop-shadow(0 0 4px color-mix(in srgb, ${color} 45%, transparent))` }}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-center font-display text-sm font-semibold tabular-nums text-ink">
        {centro ?? `${Math.round(porcentaje(valor, tope))}%`}
      </div>
    </div>
  );
}

export interface SegmentoDona {
  clave: string;
  etiqueta: string;
  valor: number;
  color: string;
}

interface DonaProps {
  segmentos: SegmentoDona[];
  /** Nombre del total que va al centro, p. ej. «ventas». */
  unidad: string;
  vacioMensaje?: string;
}

/** Partes de un total. Cada parte lleva su nombre y su cifra en la leyenda: el color nunca va solo. */
export function Dona({ segmentos, unidad, vacioMensaje = "Sin datos para mostrar." }: DonaProps) {
  const [activo, setActivo] = useState<string | null>(null);
  const total = segmentos.reduce((suma, s) => suma + s.valor, 0);
  if (total === 0) return <p className="text-sm text-text-secondary">{vacioMensaje}</p>;

  const tamano = 152;
  const grosor = 18;
  const radio = (tamano - grosor) / 2;
  const largo = 2 * Math.PI * radio;
  // 2px de separación entre partes; una sola parte no lleva hueco.
  const visibles = segmentos.filter((s) => s.valor > 0);
  const hueco = visibles.length > 1 ? 2 : 0;
  // Dónde empieza cada parte sobre el contorno: la suma de las anteriores.
  const inicios = visibles.map((_, i) => visibles.slice(0, i).reduce((suma, s) => suma + (s.valor / total) * largo, 0));
  const marcado = segmentos.find((s) => s.clave === activo);

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative" style={{ width: tamano, height: tamano }}>
        <svg width={tamano} height={tamano} className="-rotate-90" aria-hidden="true">
          <circle cx={tamano / 2} cy={tamano / 2} r={radio} fill="none" stroke="var(--color-border)" strokeOpacity={0.4} strokeWidth={grosor} />
          {visibles.map((s, i) => {
            const arco = (s.valor / total) * largo;
            return (
              <circle
                key={s.clave}
                cx={tamano / 2}
                cy={tamano / 2}
                r={radio}
                fill="none"
                stroke={s.color}
                strokeWidth={activo === s.clave ? grosor + 4 : grosor}
                strokeDasharray={`${Math.max(arco - hueco, 0.5)} ${largo}`}
                strokeDashoffset={-(inicios[i] ?? 0)}
                opacity={activo && activo !== s.clave ? 0.35 : 1}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setActivo(s.clave)}
                onMouseLeave={() => setActivo(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-escala-24 font-semibold tabular-nums text-ink">{marcado ? marcado.valor : total}</span>
          <span className="text-xs text-text-secondary">{marcado ? marcado.etiqueta.toLowerCase() : unidad}</span>
        </div>
      </div>
      <ul className="flex min-w-[10rem] flex-1 flex-col gap-2 text-sm">
        {segmentos.map((s) => (
          <li
            key={s.clave}
            className={`flex items-center gap-3 rounded-md px-2 py-1 transition-colors ${activo === s.clave ? "bg-bg" : ""}`}
            onMouseEnter={() => setActivo(s.clave)}
            onMouseLeave={() => setActivo(null)}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="flex-1 text-text-secondary">{s.etiqueta}</span>
            <span className="font-medium tabular-nums text-ink">{s.valor}</span>
            <span className="w-10 text-right text-xs tabular-nums text-text-secondary">{Math.round((s.valor / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface FilaColumna {
  clave: string;
  valor: number;
}

interface ColumnasProps {
  filas: FilaColumna[];
  /** Alto del área de dibujo en px. */
  alto?: number;
  /** Texto bajo cada columna; `null` la deja sin texto. Sin esta función no se escribe nada bajo las columnas. */
  etiqueta?: (fila: FilaColumna, indice: number) => string | null;
  /** Texto del globo al pasar el mouse. */
  globo: (fila: FilaColumna) => string;
  /** La última columna (hoy) en el color fuerte y las demás más suaves. */
  destacarUltima?: boolean;
}

/** Columnas verticales ancladas abajo, con globo al pasar el mouse o al enfocarlas con el teclado. */
export function Columnas({ filas, alto = 140, etiqueta, globo, destacarUltima = false }: ColumnasProps) {
  const maximo = Math.max(...filas.map((f) => f.valor), 1);
  return (
    <div>
      <div className="flex items-end gap-[2px] border-b border-border" style={{ height: alto }}>
        {filas.map((fila, i) => {
          const suave = destacarUltima && i < filas.length - 1;
          return (
            <div key={fila.clave} tabIndex={0} aria-label={globo(fila)} className="group relative flex h-full flex-1 items-end outline-none">
              <div
                className="w-full rounded-t-[4px] bg-primary transition-[height,opacity] duration-500 ease-out group-hover:opacity-100 group-focus:opacity-100"
                style={{
                  height: fila.valor > 0 ? `${(fila.valor / maximo) * 100}%` : 0,
                  minHeight: fila.valor > 0 ? 3 : 0,
                  opacity: suave ? 0.55 : 1,
                  boxShadow: suave ? undefined : "0 0 10px color-mix(in srgb, var(--color-primary) 40%, transparent)",
                }}
              />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-asfalto px-2 py-1 text-xs text-white shadow-lg group-hover:block group-focus:block">
                {globo(fila)}
              </span>
            </div>
          );
        })}
      </div>
      {etiqueta ? (
        <div className="mt-1 flex gap-[2px]">
          {filas.map((fila, i) => (
            <span key={fila.clave} className="flex-1 text-center text-[11px] tabular-nums text-text-secondary">
              {etiqueta(fila, i) ?? ""}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

interface MedidorProps {
  etiqueta: string;
  valor: number;
  tope: number;
  texto: string;
}

/** Barra fina con el avance de una cosa sobre su total; para listas largas donde un anillo por fila no cabe. */
export function Medidor({ etiqueta, valor, tope, texto }: MedidorProps) {
  const lleno = porcentaje(valor, tope);
  return (
    <div title={`${etiqueta}: ${texto}`}>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="truncate text-text-secondary">{etiqueta}</span>
        <span className="font-medium tabular-nums text-ink">{texto}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-border/60">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
          style={{ width: `${lleno}%`, boxShadow: "0 0 8px color-mix(in srgb, var(--color-primary) 50%, transparent)" }}
        />
      </div>
    </div>
  );
}
