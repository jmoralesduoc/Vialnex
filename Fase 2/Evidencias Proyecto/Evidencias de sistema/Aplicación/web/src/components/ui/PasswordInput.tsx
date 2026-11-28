import { useId, useState, type InputHTMLAttributes } from "react";
import { Icono } from "./Icono";

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  requerido?: boolean;
  error?: string;
}

export function PasswordInput({ label, requerido, error, id, className = "", ...props }: PasswordInputProps) {
  const idGenerado = useId();
  const inputId = id ?? idGenerado;
  const [visible, setVisible] = useState(false);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
        {requerido ? <span className="ml-0.5 text-red-600 dark:text-red-400">*</span> : null}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type={visible ? "text" : "password"}
          className={`w-full rounded-lg border px-3 py-2 pr-10 text-sm text-ink outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary ${
            error ? "border-red-500" : "border-border"
          } ${className}`}
          aria-invalid={Boolean(error)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-ink/70 hover:text-ink"
        >
          <Icono nombre={visible ? "ojoCerrado" : "ojo"} tamano={18} />
        </button>
      </div>
      {error ? <span className="text-xs text-red-600 dark:text-red-400">{error}</span> : null}
    </div>
  );
}
