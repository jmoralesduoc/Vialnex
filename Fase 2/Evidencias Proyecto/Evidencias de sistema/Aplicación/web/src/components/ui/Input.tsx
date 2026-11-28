import { useId, type InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  requerido?: boolean;
}

export function Input({ label, error, requerido, id, className = "", ...props }: InputProps) {
  const idGenerado = useId();
  const inputId = id ?? idGenerado;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
        {requerido ? <span className="ml-0.5 text-red-600 dark:text-red-400">*</span> : null}
      </label>
      <input
        id={inputId}
        className={`rounded-lg border px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary ${
          error ? "border-red-500" : "border-border"
        } ${className}`}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error ? <span className="text-xs text-red-600 dark:text-red-400">{error}</span> : null}
    </div>
  );
}
