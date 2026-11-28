import { useId, type SelectHTMLAttributes } from "react";

export interface OpcionSelect {
  valor: string;
  etiqueta: string;
  deshabilitada?: boolean;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  opciones: OpcionSelect[];
  error?: string;
  requerido?: boolean;
}

export function Select({ label, opciones, error, requerido, id, className = "", ...props }: SelectProps) {
  const idGenerado = useId();
  const selectId = id ?? idGenerado;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={selectId} className="text-sm font-medium text-ink">
        {label}
        {requerido ? <span className="ml-0.5 text-red-600 dark:text-red-400">*</span> : null}
      </label>
      <select
        id={selectId}
        className={`rounded-lg border bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary ${
          error ? "border-red-500" : "border-border"
        } ${className}`}
        aria-invalid={Boolean(error)}
        {...props}
      >
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor} disabled={opcion.deshabilitada}>
            {opcion.etiqueta}
          </option>
        ))}
      </select>
      {error ? <span className="text-xs text-red-600 dark:text-red-400">{error}</span> : null}
    </div>
  );
}
