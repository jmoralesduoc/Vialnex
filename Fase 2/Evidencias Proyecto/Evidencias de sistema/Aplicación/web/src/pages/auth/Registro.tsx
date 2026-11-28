import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button, Card, ChipsLista, MenuAcciones, StatusChip, Table, itemsDeTexto } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { useAuth } from "../../hooks/useAuth";
import { cambiarEstadoUsuario, listarUsuarios } from "../../services/usuarios.service";
import { etiquetaAcceso, type Usuario } from "../../types";

/** Lo que el formulario de alta le pasa al listado al volver. */
export interface ResultadoAlta {
  nombre: string;
  invitacionEnviada: boolean;
  avisoCorreo?: string;
  /** La ficha de operación no se creó, o se creó sin el camión habitual. La cuenta sí quedó. */
  avisoFicha?: string;
}

export function Registro() {
  const location = useLocation();
  const alta = (location.state as { alta?: ResultadoAlta } | null)?.alta;
  const puedeVerRoles = useAuth().sesion?.usuario.modulos.includes("roles") ?? false;

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  async function cargarUsuarios() {
    setCargando(true);
    setError(null);
    try {
      setUsuarios(await listarUsuarios());
    } catch (e) {
      // Sin respuesta no hay listado: vaciarlo evita mostrar datos viejos como si fueran actuales.
      setUsuarios([]);
      setError(e instanceof Error ? e.message : "No se pudo cargar el listado de usuarios.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarUsuarios();
  }, []);

  async function manejarCambioEstado(usuario: Usuario) {
    setErrorAccion(null);
    try {
      await cambiarEstadoUsuario(usuario.id, !usuario.activo);
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo cambiar el estado del usuario.");
      return;
    }
    await cargarUsuarios();
  }

  const columnas: ColumnaTabla<Usuario>[] = [
    { encabezado: "Nombre", render: (u) => u.nombre },
    { encabezado: "RUT", render: (u) => u.rut, className: "whitespace-nowrap" },
    { encabezado: "Correo", render: (u) => u.correo },
    { encabezado: "Teléfono", render: (u) => u.telefono, className: "whitespace-nowrap" },
    { encabezado: "Acceso", render: (u) => etiquetaAcceso(u), className: "whitespace-nowrap" },
    {
      encabezado: "Roles",
      render: (u) => (
        <ChipsLista items={itemsDeTexto(u.roles)} limite={2} nombreLista="roles" vacio="Sin roles" className="min-w-[10rem]" />
      ),
    },
    {
      encabezado: "Estado",
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          <StatusChip texto={u.activo ? "Activo" : "Inactivo"} tono={u.activo ? "exito" : "neutro"} />
          {/* Responde a «por qué esta persona no entra». */}
          {u.clavePendiente ? <StatusChip texto="Pendiente de primer ingreso" tono="advertencia" /> : null}
        </div>
      ),
    },
    {
      encabezado: "Acciones",
      className: "whitespace-nowrap",
      render: (u) => (
        <MenuAcciones
          etiquetaAccesible={`Acciones de ${u.nombre}`}
          acciones={[
            { etiqueta: "Ver", to: `/usuarios/${u.id}` },
            { etiqueta: "Modificar", to: `/usuarios/${u.id}/editar` },
            { etiqueta: u.activo ? "Desactivar" : "Activar", onClick: () => manejarCambioEstado(u), peligro: u.activo },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-ink">Registro de usuarios</h1>
        <div className="flex gap-3">
          {puedeVerRoles ? (
            <Link to="/usuarios/roles">
              <Button variante="secundario">Roles</Button>
            </Link>
          ) : null}
          <Link to="/usuarios/nuevo">
            <Button>Nuevo usuario</Button>
          </Link>
        </div>
      </div>

      {alta ? (
        <div className="flex flex-col gap-1">
          <p className="text-sm text-accent">
            Usuario {alta.nombre} creado correctamente.
            {alta.invitacionEnviada ? " Se le envió el correo para crear su contraseña." : null}
          </p>
          {alta.avisoCorreo ? (
            <p className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
              {alta.avisoCorreo}
            </p>
          ) : null}
          {alta.avisoFicha ? (
            <p className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
              {alta.avisoFicha}
            </p>
          ) : null}
        </div>
      ) : null}
      {errorAccion ? <p className="text-sm text-red-600 dark:text-red-400">{errorAccion}</p> : null}

      <Card titulo="Usuarios">
        {cargando ? (
          <p className="text-sm text-text-secondary">Cargando...</p>
        ) : error ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-red-600 dark:text-red-400">No se pudo cargar el listado de usuarios: {error}</p>
            <Button variante="secundario" onClick={cargarUsuarios}>
              Reintentar
            </Button>
          </div>
        ) : (
          <Table columnas={columnas} filas={usuarios} obtenerLlave={(u) => u.id} />
        )}
      </Card>
    </div>
  );
}
