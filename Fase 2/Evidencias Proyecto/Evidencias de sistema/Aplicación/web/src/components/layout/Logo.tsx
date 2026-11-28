import { useState } from "react";
import { Link } from "react-router-dom";

interface LogoProps {
  /** Si se indica, el logo es un enlace a esa ruta. */
  to?: string;
}

export function Logo({ to }: LogoProps) {
  const [imagenFalla, setImagenFalla] = useState(false);

  const contenido = imagenFalla ? (
    <span className="font-display text-[24px] font-black tracking-tight text-white">
      vial<span className="text-[#2CD4C4]">Nex</span>
    </span>
  ) : (
    <img src="/logo.png" alt="vialNex" className="h-7 w-auto" onError={() => setImagenFalla(true)} />
  );

  if (!to) return contenido;

  return (
    <Link
      to={to}
      aria-label="vialNex, ir al inicio de sesión"
      className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ruta"
    >
      {contenido}
    </Link>
  );
}
