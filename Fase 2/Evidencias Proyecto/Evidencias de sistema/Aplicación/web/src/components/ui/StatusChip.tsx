export type TonoChip = "neutro" | "info" | "exito" | "advertencia" | "peligro";

interface StatusChipProps {
  texto: string;
  tono?: TonoChip;
}

const CLASES_TONO: Record<TonoChip, string> = {
  neutro: "bg-border/60 text-ink",
  info: "bg-primary/10 text-link",
  exito: "bg-accent/10 text-accent",
  advertencia: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  peligro: "bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300",
};

export function StatusChip({ texto, tono = "neutro" }: StatusChipProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${CLASES_TONO[tono]}`}
    >
      {texto}
    </span>
  );
}
