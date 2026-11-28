import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  titulo?: string;
  acciones?: ReactNode;
}

export function Card({ titulo, acciones, className = "", children, ...props }: CardProps) {
  return (
    <div
      className={`rounded-xl border border-border bg-surface p-5 shadow-sm ${className}`}
      {...props}
    >
      {titulo ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">{titulo}</h2>
          {acciones}
        </div>
      ) : null}
      {children}
    </div>
  );
}
