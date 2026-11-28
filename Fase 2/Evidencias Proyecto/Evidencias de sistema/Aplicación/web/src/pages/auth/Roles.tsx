import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ErrorApi } from "../../api/cliente";
import { crearRolApi, listarRolesApi, modificarRolApi, type DatosRolApi, type RolApi } from "../../api/roles";
import { Button, Card, Checkbox, Input, Modal, Select, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { MODULOS } from "../../routes/modulos";
import { ChipsModulos } from "./ChipsModulos";

const FORMULARIO_VACIO: DatosRolApi = { nombre: "", descripcion: "", web: false, movil: false, perfilMovil: null, modulos: [] };

const mismoConjunto = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

const fueraDeCirculacion = (rol: Pick<RolApi, "web" | "movil">) => !rol.web && !rol.movil;

function personas(n: number): string {
  return n === 1 ? "1 persona lo tiene" : `${n} personas lo tienen`;
}

/** Solo las diferencias con el original: el PUT acepta campos sueltos y el nombre solo viaja si se renombra. */
function cambios(original: RolApi, f: DatosRolApi): Partial<DatosRolApi> {
  const datos: Partial<DatosRolApi> = {};
  if (f.nombre.trim() !== original.nombre) datos.nombre = f.nombre.trim();
  if (f.descripcion.trim() !== (original.descripcion ?? "")) datos.descripcion = f.descripcion.trim();
  if (f.web !== original.web) datos.web = f.web;
  if (f.movil !== original.movil) datos.movil = f.movil;
  if (f.perfilMovil !== original.perfilMovil) datos.perfilMovil = f.perfilMovil;
  // Sin web los módulos no se mandan: al quitar la bandera la API los vacía sola.
  if (f.web && !mismoConjunto(f.modulos, original.modulos)) datos.modulos = f.modulos;
  return datos;
}

/** Advertencias que no impiden guardar: las reglas las aplica la API. */
function advertencias(f: DatosRolApi, original: RolApi | null): string[] {
  const lista: string[] = [];
  const usuarios = original?.usuarios ?? 0;
  if (fueraDeCirculacion(f)) {
    lista.push(
      usuarios > 0
        ? `Sin web ni app el rol queda fuera de circulación. ${personas(usuarios)}: lo conservan, pero deja de darles acceso.`
        : "Sin web ni app el rol queda fuera de circulación.",
    );
  } else if (original && usuarios > 0) {
    if (original.web && !f.web) lista.push(`${personas(usuarios)}: dejará de darles acceso a la página web.`);
    if (original.movil && !f.movil) lista.push(`${personas(usuarios)}: dejará de darles acceso a la app.`);
  }
  if (original && original.web && !f.web && original.modulos.length > 0) {
    lista.push(`Al quitarle la página web, la API le vacía los módulos (${original.modulos.length}).`);
  }
  if (f.perfilMovil && !f.movil) lista.push("Un perfil móvil exige que el rol deje entrar a la app.");
  return lista;
}

interface FormularioRolProps {
  original: RolApi | null;
  /** Perfiles móviles que existen hoy, sacados de los roles: la web no tiene su propia lista. */
  perfiles: string[];
  alGuardar: () => void;
  alCancelar: () => void;
}

function FormularioRol({ original, perfiles, alGuardar, alCancelar }: FormularioRolProps) {
  const [formulario, setFormulario] = useState<DatosRolApi>(
    original
      ? {
          nombre: original.nombre,
          descripcion: original.descripcion ?? "",
          web: original.web,
          movil: original.movil,
          perfilMovil: original.perfilMovil,
          modulos: original.modulos,
        }
      : FORMULARIO_VACIO,
  );
  const [errorNombre, setErrorNombre] = useState<string | null>(null);
  const [confirmaRenombre, setConfirmaRenombre] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const renombrando = original !== null && formulario.nombre.trim() !== original.nombre;
  const avisos = advertencias(formulario, original);

  function actualizar(c: Partial<DatosRolApi>) {
    setFormulario({ ...formulario, ...c });
  }

  async function manejarEnvio(evento: FormEvent) {
    evento.preventDefault();
    setErrorEnvio(null);
    if (!formulario.nombre.trim()) {
      setErrorNombre("Ingresa el nombre del rol.");
      return;
    }
    setErrorNombre(null);

    setGuardando(true);
    try {
      if (original) {
        const datos = cambios(original, formulario);
        if (Object.keys(datos).length > 0) await modificarRolApi(original.id, datos);
      } else {
        await crearRolApi({
          ...formulario,
          nombre: formulario.nombre.trim(),
          descripcion: formulario.descripcion.trim(),
          modulos: formulario.web ? formulario.modulos : [],
        });
      }
      alGuardar();
    } catch (e) {
      // 409: ya existe ese nombre. 422: perfil inválido, perfil sin app, o rol que no sirve en ninguna parte.
      setErrorEnvio(e instanceof ErrorApi ? e.mensajes.join(" ") : "No se pudo guardar el rol.");
      setGuardando(false);
    }
  }

  // Módulos que el rol ya tenía y que la web no conoce: se muestran para que el PUT no los borre sin verse.
  const otrosModulos = (original?.modulos ?? []).filter((id) => !MODULOS.some((m) => m.id === id));

  function alternarModulo(id: string, marcado: boolean) {
    actualizar({ modulos: marcado ? [...formulario.modulos, id] : formulario.modulos.filter((m) => m !== id) });
  }

  const opcionesPerfil = [
    { valor: "", etiqueta: "Ninguno" },
    ...perfiles.map((perfil) => ({ valor: perfil, etiqueta: perfil })),
  ];

  return (
    <form onSubmit={manejarEnvio} noValidate className="flex flex-col gap-4">
      <Input
        label="Nombre"
        requerido
        value={formulario.nombre}
        onChange={(e) => {
          actualizar({ nombre: e.target.value });
          setConfirmaRenombre(false);
        }}
        error={errorNombre ?? undefined}
      />

      {renombrando ? (
        <div className="flex flex-col gap-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3 text-sm text-amber-900 dark:text-amber-100">
          <p className="font-medium">Cuidado: va a renombrar «{original.nombre}».</p>
          <p>
            Las funciones de la base comparan los roles por nombre: por ejemplo, registrar_carga pide «bodega» y
            registrar_entrega pide «transporte». Si una de ellas usa este rol, deja de funcionar sin ningún error
            visible.
          </p>
          {original.usuarios > 0 ? <p>{personas(original.usuarios)}.</p> : null}
          <Checkbox
            label="Entiendo el riesgo y quiero renombrarlo"
            checked={confirmaRenombre}
            onChange={(e) => setConfirmaRenombre(e.target.checked)}
          />
        </div>
      ) : null}

      <Input
        label="Descripción"
        value={formulario.descripcion}
        onChange={(e) => actualizar({ descripcion: e.target.value })}
      />

      <div className="flex flex-col gap-3">
        <Checkbox label="Sirve en la página web" checked={formulario.web} onChange={(e) => actualizar({ web: e.target.checked })} />
        <Checkbox label="Deja entrar a la app móvil" checked={formulario.movil} onChange={(e) => actualizar({ movil: e.target.checked })} />
      </div>

      <Select
        label="Perfil móvil (pantalla de inicio en la app)"
        value={formulario.perfilMovil ?? ""}
        onChange={(e) => actualizar({ perfilMovil: e.target.value || null })}
        opciones={opcionesPerfil}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-ink">Módulos de la página web</legend>
        {!formulario.web ? (
          <p className="text-xs text-text-secondary">Sin acceso web el rol no abre módulos.</p>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          {MODULOS.map((modulo) => (
            <Checkbox
              key={modulo.id}
              label={modulo.nombre}
              title={modulo.id}
              disabled={!formulario.web}
              checked={formulario.modulos.includes(modulo.id)}
              onChange={(e) => alternarModulo(modulo.id, e.target.checked)}
            />
          ))}
          {otrosModulos.map((id) => (
            <Checkbox
              key={id}
              label={`${id} (la web no lo usa)`}
              disabled={!formulario.web}
              checked={formulario.modulos.includes(id)}
              onChange={(e) => alternarModulo(id, e.target.checked)}
            />
          ))}
        </div>
      </fieldset>

      {avisos.map((aviso) => (
        <p key={aviso} className="text-xs text-amber-700 dark:text-amber-300">
          {aviso}
        </p>
      ))}

      {errorEnvio ? <p className="text-sm text-red-600 dark:text-red-400">{errorEnvio}</p> : null}

      <div className="flex justify-end gap-3">
        <Button type="button" variante="secundario" onClick={alCancelar} disabled={guardando}>
          Cancelar
        </Button>
        <Button type="submit" cargando={guardando} disabled={renombrando && !confirmaRenombre}>
          {original ? "Guardar cambios" : "Crear rol"}
        </Button>
      </div>
    </form>
  );
}

export function Roles() {
  const [roles, setRoles] = useState<RolApi[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** null: cerrado; "nuevo": alta; un rol: edición. */
  const [editando, setEditando] = useState<RolApi | "nuevo" | null>(null);

  async function cargar() {
    setCargando(true);
    setError(null);
    try {
      setRoles(await listarRolesApi());
    } catch (e) {
      setRoles([]);
      setError(e instanceof Error ? e.message : "No se pudo cargar la lista de roles.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  const perfiles = [...new Set(roles.map((rol) => rol.perfilMovil).filter((p): p is string => p !== null))];

  const columnas: ColumnaTabla<RolApi>[] = [
    { encabezado: "Nombre", render: (r) => r.nombre },
    { encabezado: "Descripción", render: (r) => r.descripcion ?? "" },
    { encabezado: "Web", render: (r) => (r.web ? "Sí" : "No") },
    { encabezado: "App", render: (r) => (r.movil ? "Sí" : "No") },
    { encabezado: "Perfil móvil", render: (r) => r.perfilMovil ?? "—" },
    { encabezado: "Módulos", render: (r) => <ChipsModulos ids={r.modulos} vacio="—" /> },
    { encabezado: "Personas", render: (r) => r.usuarios },
    {
      encabezado: "Estado",
      render: (r) =>
        fueraDeCirculacion(r) ? <StatusChip texto="Fuera de circulación" tono="neutro" /> : <StatusChip texto="En uso" tono="exito" />,
    },
    {
      encabezado: "Acciones",
      render: (r) => (
        <Button variante="fantasma" onClick={() => setEditando(r)}>
          Modificar
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Roles</h1>
          <p className="text-sm text-text-secondary">
            Los roles no se borran: para sacar uno de circulación, quítele la web y la app.
          </p>
        </div>
        <div className="flex gap-3">
          <Link to="/usuarios">
            <Button variante="secundario">Volver a usuarios</Button>
          </Link>
          <Button onClick={() => setEditando("nuevo")} disabled={cargando || error !== null}>
            Nuevo rol
          </Button>
        </div>
      </div>

      <Card titulo="Roles">
        {cargando ? (
          <p className="text-sm text-text-secondary">Cargando...</p>
        ) : error ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-red-600 dark:text-red-400">No se pudo cargar la lista de roles: {error}</p>
            <Button variante="secundario" onClick={cargar}>
              Reintentar
            </Button>
          </div>
        ) : (
          <Table columnas={columnas} filas={roles} obtenerLlave={(r) => String(r.id)} />
        )}
      </Card>

      <Modal
        abierto={editando !== null}
        titulo={editando === "nuevo" ? "Nuevo rol" : `Modificar rol «${editando?.nombre ?? ""}»`}
        onCerrar={() => setEditando(null)}
      >
        {editando !== null ? (
          <FormularioRol
            key={editando === "nuevo" ? "nuevo" : editando.id}
            original={editando === "nuevo" ? null : editando}
            perfiles={perfiles}
            alGuardar={() => {
              setEditando(null);
              cargar();
            }}
            alCancelar={() => setEditando(null)}
          />
        ) : null}
      </Modal>
    </div>
  );
}
