import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorApi } from "../../api/cliente";
import { confirmarCodigoApi } from "../../api/contrasena";
import { Logo } from "../../components/layout/Logo";
import { Button, Card, Input, PasswordInput } from "../../components/ui";
import { codigoValido, errorDeClave } from "../../lib/clave";
import { BotonTemaFlotante } from "../../components/layout/BotonTema";

type Errores = Partial<Record<"codigo" | "clave" | "confirmarClave", string>>;

/** Confirma el código recibido por correo y deja la contraseña nueva. */
export function ConfirmarClave() {
  const navigate = useNavigate();
  const estado = (useLocation().state ?? {}) as { correo?: string; mensaje?: string };
  const [codigo, setCodigo] = useState("");
  const [clave, setClave] = useState("");
  const [confirmarClave, setConfirmarClave] = useState("");
  const [errores, setErrores] = useState<Errores>({});
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Sin correo (p. ej. tras recargar la página) no hay nada que confirmar.
  if (!estado.correo) {
    return <Navigate to="/clave/solicitar" replace />;
  }
  const correo = estado.correo;

  async function manejarEnvio(evento: FormEvent) {
    evento.preventDefault();
    setErrorApi(null);

    const nuevos: Errores = {};
    if (!codigoValido(codigo)) nuevos.codigo = "El código tiene exactamente 6 dígitos.";
    const errorClave = errorDeClave(clave);
    if (errorClave) nuevos.clave = errorClave;
    if (clave !== confirmarClave) nuevos.confirmarClave = "Las contraseñas no coinciden.";
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;

    setEnviando(true);
    try {
      const { mensaje } = await confirmarCodigoApi(correo, codigo, clave, confirmarClave);
      navigate("/login", { replace: true, state: { correo, aviso: mensaje } });
    } catch (e) {
      // El mensaje de la API es genérico a propósito: se muestra tal cual.
      setErrorApi(e instanceof ErrorApi ? e.mensajes.join(" ") : "No se pudo guardar la contraseña.");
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

        <Card titulo="Ingresa el código">
          <form onSubmit={manejarEnvio} className="flex flex-col gap-4">
            {estado.mensaje ? <p className="text-sm text-text-secondary">{estado.mensaje}</p> : null}
            <Input
              label="Código"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
              error={errores.codigo}
            />
            <PasswordInput
              label="Contraseña nueva"
              autoComplete="new-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              error={errores.clave}
            />
            <PasswordInput
              label="Repite la contraseña"
              autoComplete="new-password"
              value={confirmarClave}
              onChange={(e) => setConfirmarClave(e.target.value)}
              error={errores.confirmarClave}
            />
            <p className="text-xs text-text-secondary">
              8 a 72 caracteres, con al menos una letra y un número.
            </p>

            {errorApi ? <p className="text-sm text-red-600 dark:text-red-400">{errorApi}</p> : null}

            <Button type="submit" cargando={enviando}>
              Guardar contraseña
            </Button>

            <p className="text-center text-sm">
              <Link to="/clave/solicitar" className="text-link hover:underline">
                Pedir otro código
              </Link>
            </p>
          </form>
        </Card>
      </div>
    </div>
  );
}
