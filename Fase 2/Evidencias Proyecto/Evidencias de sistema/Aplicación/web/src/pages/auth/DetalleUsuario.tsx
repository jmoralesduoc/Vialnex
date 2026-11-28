import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Button, Card, ChipsLista, StatusChip, itemsDeTexto } from "../../components/ui";
import { formatearFecha, formatearFechaHora } from "../../lib/formato";
import { ChipsModulos } from "./ChipsModulos";
import { listarRolesApi } from "../../api/roles";
import { obtenerFichaDeUsuario } from "../../services/personal.service";
import { obtenerUsuario } from "../../services/usuarios.service";
import { etiquetaAcceso, type HistorialUsuario, type Persona, type Usuario } from "../../types";

function UltimaModificacion({ historial }: { historial: HistorialUsuario }) {
  if (!historial.modificadoEn) return <>Sin modificaciones</>;
  const fecha = formatearFechaHora(historial.modificadoEn);
  if (historial.modificadoPorNombre) return <>{fecha} · por {historial.modificadoPorNombre}</>;
  // La fecha la pone un disparador de la base, así que también registra cambios hechos por fuera de la
  // aplicación. No es un error, pero conviene que se vea: nadie de la aplicación hizo ese cambio.
  return (
    <div className="flex flex-col items-start gap-1">
      <span>
        {fecha} <StatusChip texto="Fuera de la aplicación" tono="info" />
      </span>
      <span className="text-xs text-text-secondary">
        El cambio no pasó por la aplicación (por ejemplo, un script o un UPDATE directo en la base), por eso no hay
        un nombre asociado.
      </span>
    </div>
  );
}

export function DetalleUsuario() {
  const { id } = useParams<{ id: string }>();
  const estado = useLocation().state as { guardado?: boolean; avisoFicha?: string } | null;
  const [usuario, setUsuario] = useState<(Usuario & { historial: HistorialUsuario; modulos: string[] }) | null>(null);
  // undefined: no se pudo consultar; null: no tiene ficha.
  const [ficha, setFicha] = useState<Persona | null | undefined>(undefined);
  const [rolesDeOperacion, setRolesDeOperacion] = useState<string[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!id) return;
    setCargando(true);
    setError(null);
    try {
      // La ficha es complementaria: si no se puede consultar, el usuario se muestra igual.
      const [u, f, roles] = await Promise.all([
        obtenerUsuario(id),
        obtenerFichaDeUsuario(id).catch(() => undefined),
        listarRolesApi().catch(() => []),
      ]);
      setUsuario(u);
      setFicha(f);
      // Los de operación son los que tienen perfil móvil (bodega, transporte): los que necesitan ficha.
      setRolesDeOperacion(roles.filter((r) => r.perfilMovil !== null).map((r) => r.nombre));
    } catch (e) {
      setUsuario(null);
      setError(e instanceof Error ? e.message : "No se pudo cargar el usuario.");
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (cargando) return <p className="text-sm text-text-secondary">Cargando...</p>;

  if (error || !usuario) {
    return (
      <Card className="max-w-md">
        <p className="text-sm text-red-600 dark:text-red-400">No se pudo cargar el usuario: {error ?? "no encontrado."}</p>
        <div className="mt-3 flex gap-3">
          <Button variante="secundario" onClick={cargar}>
            Reintentar
          </Button>
          <Link to="/usuarios" className="self-center text-sm text-link">
            Volver al listado
          </Link>
        </div>
      </Card>
    );
  }

  const campos: [string, ReactNode][] = [
    ["Correo", usuario.correo],
    ["RUT", usuario.rut || "—"],
    ["Teléfono", usuario.telefono || "—"],
    ["Acceso", etiquetaAcceso(usuario)],
    ["Roles", <ChipsLista items={itemsDeTexto(usuario.roles)} limite={Infinity} nombreLista="roles" vacio="Sin roles" />],
    // La unión de los módulos de sus roles web: responde a «por qué no ve tal pantalla».
    ["Módulos", <ChipsModulos ids={usuario.modulos} limite={Infinity} vacio="Ninguno" />],
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">{usuario.nombre}</h1>
          <div className="mt-1 flex flex-wrap gap-1">
            <StatusChip texto={usuario.activo ? "Activo" : "Inactivo"} tono={usuario.activo ? "exito" : "neutro"} />
            {usuario.clavePendiente ? <StatusChip texto="Pendiente de primer ingreso" tono="advertencia" /> : null}
          </div>
        </div>
        <div className="flex gap-3">
          <Link to="/usuarios">
            <Button variante="secundario">Volver al listado</Button>
          </Link>
          <Link to={`/usuarios/${usuario.id}/editar`}>
            <Button>Modificar</Button>
          </Link>
        </div>
      </div>

      {estado?.guardado ? <p className="text-sm text-accent">Cambios guardados.</p> : null}
      {estado?.avisoFicha ? <p className="text-sm text-amber-700 dark:text-amber-300">{estado.avisoFicha}</p> : null}

      <Card titulo="Datos del usuario">
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          {campos.map(([etiqueta, valor]) => (
            <div key={etiqueta}>
              <dt className="text-text-secondary">{etiqueta}</dt>
              <dd className="text-ink">{valor}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* Sin ficha no se le asignan rutas. Se muestra para que no se descubra recién cuando falla. */}
      {ficha ? (
        <Card titulo="Ficha de operación">
          <dl className="grid gap-3 text-sm md:grid-cols-2">
            <div>
              <dt className="text-text-secondary">Cargo</dt>
              <dd className="text-ink">{ficha.cargo || "—"}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Licencia</dt>
              <dd className="text-ink">
                {ficha.licencia || "—"}
                {ficha.licenciaVence ? ` · vence el ${formatearFecha(ficha.licenciaVence)}` : ""}
              </dd>
            </div>
            {/* Es el camión con que sale a ruta: al crear una ruta, el conductor se toma de aquí. */}
            <div>
              <dt className="text-text-secondary">Camión asignado</dt>
              <dd className="text-ink">{ficha.vehiculoHabitual?.etiqueta ?? "Sin camión asignado"}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Estado</dt>
              <dd className="flex flex-wrap gap-1">
                <StatusChip texto={ficha.activo ? "Ficha activa" : "Ficha inactiva"} tono={ficha.activo ? "exito" : "neutro"} />
                {ficha.activo && !ficha.puedeEntrar ? <StatusChip texto="No puede entrar" tono="advertencia" /> : null}
              </dd>
            </div>
          </dl>
        </Card>
      ) : ficha === null && rolesDeOperacion.some((nombre) => usuario.roles.includes(nombre)) ? (
        <p className="text-sm text-amber-700 dark:text-amber-300">
          Tiene un rol de operación pero no tiene ficha: no se le pueden asignar rutas. Se crea al guardarlo desde
          Modificar.
        </p>
      ) : null}

      <Card titulo="Historial">
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          <div>
            <dt className="text-text-secondary">Creado</dt>
            <dd className="text-ink">{formatearFechaHora(usuario.historial.creadoEn)}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">Última modificación</dt>
            <dd className="text-ink">
              <UltimaModificacion historial={usuario.historial} />
            </dd>
          </div>
          <div>
            {/* Va aparte: iniciar sesión no cuenta como modificación. */}
            <dt className="text-text-secondary">Último acceso</dt>
            <dd className="text-ink">
              {usuario.historial.ultimoAccesoEn ? formatearFechaHora(usuario.historial.ultimoAccesoEn) : "Nunca ha ingresado"}
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
