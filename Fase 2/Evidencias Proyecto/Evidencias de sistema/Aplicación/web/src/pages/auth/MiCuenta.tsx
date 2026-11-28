import { Fragment, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ErrorApi } from "../../api/cliente";
import { cambiarMiClaveApi, misDatosApi } from "../../api/contrasena";
import { Button, Card, ChipsLista, PasswordInput, itemsDeTexto } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { errorDeClave } from "../../lib/clave";
import { ETIQUETA_AREA, ORDEN_AREAS, modulosDisponibles } from "../../routes/modulos";

type Errores = Partial<Record<"claveActual" | "clave" | "confirmarClave", string>>;

/** Datos de la cuenta conectada y cambio de contraseña. */
export function MiCuenta() {
  const { sesion, cerrarConAviso } = useAuth();
  const [datos, setDatos] = useState<{ nombre?: string; email?: string; roles?: string[] } | null>(null);
  const [claveActual, setClaveActual] = useState("");
  const [clave, setClave] = useState("");
  const [confirmarClave, setConfirmarClave] = useState("");
  const [errores, setErrores] = useState<Errores>({});
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    // Si falla se siguen mostrando los datos de la sesión.
    misDatosApi().then(setDatos, () => setDatos(null));
  }, []);

  if (!sesion) return null;
  const { usuario } = sesion;
  const modulos = modulosDisponibles(usuario.modulos);
  const areasConAcceso = ORDEN_AREAS.filter((area) => modulos.some((m) => m.area === area));

  async function manejarEnvio(evento: FormEvent) {
    evento.preventDefault();
    setErrorApi(null);

    const nuevos: Errores = {};
    if (!claveActual) nuevos.claveActual = "Ingresa tu contraseña actual.";
    const errorClave = errorDeClave(clave);
    if (errorClave) nuevos.clave = errorClave;
    else if (clave === claveActual) nuevos.clave = "La contraseña nueva no puede ser igual a la actual.";
    if (clave !== confirmarClave) nuevos.confirmarClave = "Las contraseñas no coinciden.";
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;

    setEnviando(true);
    try {
      const { mensaje } = await cambiarMiClaveApi(Number(usuario.id), claveActual, clave, confirmarClave);
      // El servidor invalidó el token: se cierra la sesión y se pide ingresar de nuevo.
      cerrarConAviso(`${mensaje} Vuelve a iniciar sesión.`);
    } catch (e) {
      setErrorApi(e instanceof ErrorApi ? e.mensajes.join(" ") : "No se pudo cambiar la contraseña.");
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-ink">Mi cuenta</h1>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card titulo="Mis datos">
            <dl className="grid grid-cols-[6rem_1fr] gap-2 text-sm">
              <dt className="text-text-secondary">Nombre</dt>
              <dd className="text-ink">{datos?.nombre ?? usuario.nombre}</dd>
              <dt className="text-text-secondary">Correo</dt>
              <dd className="text-ink">{datos?.email ?? usuario.correo}</dd>
              <dt className="text-text-secondary">Roles</dt>
              <dd className="text-ink">
                <ChipsLista items={itemsDeTexto(datos?.roles ?? usuario.roles)} limite={Infinity} nombreLista="roles" vacio="Sin roles" />
              </dd>
            </dl>
          </Card>

          <Card titulo="Mis accesos">
            {areasConAcceso.length === 0 ? (
              <p className="text-sm text-text-secondary">Tu cuenta no tiene pantallas asignadas.</p>
            ) : (
              <dl className="grid grid-cols-[8rem_1fr] gap-x-2 gap-y-3 text-sm">
                {areasConAcceso.map((area) => (
                  <Fragment key={area}>
                    <dt className="text-text-secondary">{ETIQUETA_AREA[area]}</dt>
                    <dd className="flex flex-wrap gap-x-4 gap-y-1">
                      {modulos
                        .filter((m) => m.area === area)
                        .map((m) => (
                          <Link
                            key={m.id}
                            to={m.path}
                            className="font-medium text-link underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
                          >
                            {m.nombre}
                          </Link>
                        ))}
                    </dd>
                  </Fragment>
                ))}
              </dl>
            )}
          </Card>
        </div>

        <Card titulo="Cambiar contraseña">
          <form onSubmit={manejarEnvio} className="flex flex-col gap-4">
            <p className="text-sm text-text-secondary">
              Al cambiarla se cerrará tu sesión y deberás ingresar de nuevo.
            </p>
            <PasswordInput
              label="Contraseña actual"
              autoComplete="current-password"
              value={claveActual}
              onChange={(e) => setClaveActual(e.target.value)}
              error={errores.claveActual}
            />
            <PasswordInput
              label="Contraseña nueva"
              autoComplete="new-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              error={errores.clave}
            />
            <PasswordInput
              label="Repite la contraseña nueva"
              autoComplete="new-password"
              value={confirmarClave}
              onChange={(e) => setConfirmarClave(e.target.value)}
              error={errores.confirmarClave}
            />
            <p className="text-xs text-text-secondary">
              8 a 72 caracteres, con al menos una letra y un número.
            </p>

            {errorApi ? <p className="text-sm text-red-600 dark:text-red-400">{errorApi}</p> : null}

            <Button type="submit" cargando={enviando} className="self-start">
              Cambiar contraseña
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
