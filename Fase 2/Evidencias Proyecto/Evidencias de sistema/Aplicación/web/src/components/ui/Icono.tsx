import type { SVGProps } from "react";

export type NombreIcono = "usuario" | "pantalla" | "movil" | "escudo" | "guardar" | "papelera" | "equis" | "ojo" | "ojoCerrado" | "chevron" | "subir" | "campana" | "prohibido" | "info" | "puntos" | "camion" | "caja" | "documento" | "moneda" | "bandera" | "carro";

const TRAZADOS: Record<NombreIcono, string[]> = {
  usuario: ["M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"],
  pantalla: ["M3 5h18v11H3z", "M8 20h8", "M12 16v4"],
  movil: ["M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z", "M11 18h2"],
  escudo: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z", "M9 12l2 2 4-4"],
  guardar: ["M5 3h11l3 3v15H5z", "M8 3v5h7V3", "M8 21v-7h8v7"],
  papelera: ["M4 7h16", "M10 11v6", "M14 11v6", "M6 7l1 13h10l1-13", "M9 7V4h6v3"],
  equis: ["M6 6l12 12", "M18 6L6 18"],
  ojo: ["M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
  ojoCerrado: ["M3 3l18 18", "M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.7", "M6.6 6.7C3.6 8.6 2 12 2 12s4 7 10 7c1.5 0 2.9-.4 4.1-1", "M9.9 9.9a3 3 0 0 0 4.2 4.2"],
  chevron: ["M6 9l6 6 6-6"],
  campana: ["M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9", "M13.7 21a2 2 0 0 1-3.4 0"],
  subir: ["M12 16V4", "M7 9l5-5 5 5", "M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"],
  prohibido: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M5.6 5.6l12.8 12.8"],
  info: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 11v5", "M12 8h.01"],
  camion: ["M3 6h11v10H3z", "M14 9h4l3 3v4h-7", "M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
  caja: ["M21 8l-9-5-9 5 9 5 9-5z", "M3 8v8l9 5 9-5V8", "M12 13v8"],
  documento: ["M6 3h8l4 4v14H6z", "M14 3v4h4", "M9 12h6", "M9 16h6"],
  moneda: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5", "M12 6.5v11"],
  bandera: ["M5 21V4", "M5 4h12l-2 4 2 4H5"],
  carro: ["M3 4h2l2.4 11h10.2L20 8H6.2", "M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z", "M17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"],
  // Tres puntos: se dibujan con trazo grueso (`strokeWidth={3}`) para que se lean como círculos.
  puntos: ["M5 12h.01", "M12 12h.01", "M19 12h.01"],
};

interface IconoProps extends SVGProps<SVGSVGElement> {
  nombre: NombreIcono;
  tamano?: number;
}

export function Icono({ nombre, tamano = 20, ...props }: IconoProps) {
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {TRAZADOS[nombre].map((trazado) => (
        <path key={trazado} d={trazado} />
      ))}
    </svg>
  );
}
