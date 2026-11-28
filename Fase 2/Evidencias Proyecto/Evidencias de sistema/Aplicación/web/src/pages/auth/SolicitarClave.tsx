import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ErrorApi } from "../../api/cliente";
import { solicitarCodigoApi } from "../../api/contrasena";
import { Logo } from "../../components/layout/Logo";
import { Button, Card, Input } from "../../components/ui";
import { BotonTemaFlotante } from "../../components/layout/BotonTema";

/** Pide el código al correo. Sirve para crear la contraseña (?modo=crear) y para recuperarla. */
export function SolicitarClave() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const creando = params.get("modo") === "crear";
  const [correo, setCorreo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function manejarEnvio(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const { mensaje } = await solicitarCodigoApi(correo.trim());
      navigate("/clave/confirmar", { state: { correo: correo.trim(), mensaje } });
    } catch (e) {
      setError(e instanceof ErrorApi ? e.mensajes.join(" ") : "No se pudo enviar el código.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-dark px-4">
      <BotonTemaFlotante />
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo to="/login" />
        </div>

        <Card titulo={creando ? "Crear mi contraseña" : "Recuperar mi contraseña"}>
          <form onSubmit={manejarEnvio} className="flex flex-col gap-4">
            <p className="text-sm text-text-secondary">
              Escribe tu correo y te enviaremos un código de 6 dígitos.
            </p>
            <Input
              label="Correo"
              type="email"
              autoComplete="email"
              required
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />

            {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

            <Button type="submit" cargando={enviando}>
              Enviar código
            </Button>

            <p className="text-center text-sm">
              <Link to="/login" className="text-link hover:underline">
                Volver a ingresar
              </Link>
            </p>
          </form>
        </Card>
      </div>
    </div>
  );
}
