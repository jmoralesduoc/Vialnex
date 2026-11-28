import { Link } from "react-router-dom";
import { Card } from "../components/ui";
import { BotonTemaFlotante } from "../components/layout/BotonTema";

export function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <BotonTemaFlotante />
      <Card className="max-w-md text-center">
        <h1 className="text-2xl font-semibold text-ink">404</h1>
        <p className="mt-2 text-sm text-text-secondary">
          La página que buscas no existe.
        </p>
        <Link to="/panel" className="mt-4 inline-block text-sm font-medium text-link">
          Volver al panel
        </Link>
      </Card>
    </div>
  );
}
