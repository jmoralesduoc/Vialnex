import { useEffect, useState } from "react";
import { textoHace } from "../lib/refresco";

interface MarcaActualizacionProps {
  actualizadoEn: number | null;
  /** Mensaje del último refresco fallido; los datos en pantalla son los anteriores. */
  fallo?: string;
}

/**
 * «Actualizado hace 12 s». Lleva su propio reloj para que el segundero no vuelva a dibujar toda la pantalla. El texto
 * que cambia cada segundo no se anuncia a lectores de pantalla; el aviso de falla sí, una vez.
 */
export function MarcaActualizacion({ actualizadoEn, fallo }: MarcaActualizacionProps) {
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(reloj);
  }, []);

  if (actualizadoEn === null) return null;
  const hace = textoHace(ahora - actualizadoEn);

  return (
    <div className="flex flex-col items-end gap-0.5 text-right text-xs">
      <span className="tabular-nums text-text-secondary">Actualizado {hace}</span>
      {fallo ? (
        <span role="status" title={fallo} className="text-amber-700 dark:text-amber-300">
          No se pudo actualizar; se muestran los datos anteriores.
        </span>
      ) : null}
    </div>
  );
}
