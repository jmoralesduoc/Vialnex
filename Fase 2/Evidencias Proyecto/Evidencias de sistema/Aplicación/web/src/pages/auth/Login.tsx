import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button, Card, Input } from "../../components/ui";
import { Logo } from "../../components/layout/Logo";
import { useAuth } from "../../hooks/useAuth";
import { BotonTemaFlotante } from "../../components/layout/BotonTema";

interface ErroresFormulario {
  correo?: string;
  password?: string;
}

function validarCorreo(correo: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo);
}

export function Login() {
  const { sesion, login, iniciando, errorLogin, avisoSesion } = useAuth();
  const navigate = useNavigate();
  const estado = (useLocation().state ?? {}) as { correo?: string; aviso?: string };
  const [correo, setCorreo] = useState(estado.correo ?? "");
  const [password, setPassword] = useState("");
  const [errores, setErrores] = useState<ErroresFormulario>({});

  if (sesion) {
    return <Navigate to="/panel" replace />;
  }

  async function manejarEnvio(evento: FormEvent) {
    evento.preventDefault();

    const nuevosErrores: ErroresFormulario = {};
    if (!validarCorreo(correo)) {
      nuevosErrores.correo = "Ingresa un correo válido.";
    }
    if (password.length < 4) {
      nuevosErrores.password = "La contraseña debe tener al menos 4 caracteres.";
    }
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    try {
      await login({ correo, password });
      navigate("/panel");
    } catch {
      // El error ya queda expuesto por errorLogin desde el contexto.
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-dark px-4">
      <BotonTemaFlotante />
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo to="/login" />
        </div>

        <Card>
          <form onSubmit={manejarEnvio} className="flex flex-col gap-4">
            <Input
              label="Correo"
              type="email"
              autoComplete="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              error={errores.correo}
            />
            <Input
              label="Contraseña"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errores.password}
            />

            {estado.aviso ? <p className="text-sm text-green-700 dark:text-green-400">{estado.aviso}</p> : null}
            {avisoSesion && !errorLogin ? <p className="text-sm text-amber-700 dark:text-amber-300">{avisoSesion}</p> : null}
            {errorLogin ? <p className="text-sm text-red-600 dark:text-red-400">{errorLogin}</p> : null}

            <Button type="submit" cargando={iniciando}>
              Iniciar sesión
            </Button>

            <p className="text-center text-sm text-text-secondary">
              <Link to="/clave/solicitar?modo=crear" className="text-link hover:underline">
                ¿Primera vez? Crear mi contraseña
              </Link>
              {" · "}
              <Link to="/clave/solicitar" className="text-link hover:underline">
                Olvidé mi contraseña
              </Link>
            </p>
          </form>
        </Card>
      </div>
    </div>
  );
}
