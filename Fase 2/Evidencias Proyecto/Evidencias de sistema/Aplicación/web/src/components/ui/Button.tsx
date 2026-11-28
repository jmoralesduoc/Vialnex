import type { ButtonHTMLAttributes } from "react";

type Variante = "primario" | "acento" | "secundario" | "peligro" | "fantasma";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  cargando?: boolean;
}

const CLASES_VARIANTE: Record<Variante, string> = {
  primario: "bg-primary text-white hover:bg-primary/90 focus-visible:outline-primary",
  acento: "bg-accent text-white hover:bg-accent/90 focus-visible:outline-accent",
  secundario:
    "bg-surface text-ink border border-border hover:bg-bg focus-visible:outline-primary",
  peligro: "bg-red-600 text-white hover:bg-red-700 focus-visible:outline-red-600",
  fantasma: "bg-transparent text-ink hover:bg-bg focus-visible:outline-primary",
};

export function Button({
  variante = "primario",
  cargando = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${CLASES_VARIANTE[variante]} ${className}`}
      disabled={disabled || cargando}
      {...props}
    >
      {cargando ? "Guardando..." : children}
    </button>
  );
}
