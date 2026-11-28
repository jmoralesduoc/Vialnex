import { Card } from "../components/ui";

interface ProximamenteProps {
  nombre: string;
}

export function Proximamente({ nombre }: ProximamenteProps) {
  return (
    <Card className="mx-auto max-w-lg text-center">
      <p className="text-sm font-medium uppercase tracking-wide text-accent">Próximamente</p>
      <h1 className="mt-2 text-xl font-semibold text-ink">{nombre}</h1>
      <p className="mt-2 text-sm text-text-secondary">
        Este módulo todavía no está construido en esta etapa del proyecto.
      </p>
    </Card>
  );
}
