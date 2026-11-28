import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ErrorApi } from "../../api/cliente";
import { Button, Card, Checkbox, Icono, Input, Select } from "../../components/ui";
import type { NombreIcono } from "../../components/ui/Icono";
import { listarRolesApi, type RolApi } from "../../api/roles";
import { listarVehiculosApi, type VehiculoApi } from "../../api/vehiculos";
import { mensajeDeError } from "../../lib/erroresApi";
import { guardarFicha, obtenerFichaDeUsuario, PERFIL_CONDUCTOR, type DatosFicha } from "../../services/personal.service";
import { crearUsuario, modificarUsuario, obtenerUsuario } from "../../services/usuarios.service";
import type { Persona, Usuario } from "../../types";
import type { ResultadoAlta } from "./Registro";

interface Formulario {
  nombre: string;
  rut: string;
  correo: string;
  telefono: string;
  estado: "activo" | "inactivo";
  accesoWeb: boolean;
  accesoMovil: boolean;
  /** Nombres de rol marcados, web y móvil juntos: es el conjunto que se manda a la API. */
  roles: string[];
}

type Errores = Partial<Record<"nombre" | "rut" | "correo" | "cargo", string>>;

const FORMULARIO_INICIAL: Formulario = {
  nombre: "",
  rut: "",
  correo: "",
  telefono: "",
  estado: "activo",
  accesoWeb: false,
  accesoMovil: false,
  roles: [],
};

function formularioDesdeUsuario(u: Usuario): Formulario {
  return {
    nombre: u.nombre,
    rut: u.rut,
    correo: u.correo,
    telefono: u.telefono,
    estado: u.activo ? "activo" : "inactivo",
    accesoWeb: u.accesoWeb,
    accesoMovil: u.accesoMovil,
    roles: u.roles,
  };
}

const FICHA_INICIAL: DatosFicha = { cargo: "", licencia: "", licenciaVence: "", vehiculoHabitualId: "", activo: true };

function datosDesdeFicha(p: Persona): DatosFicha {
  return {
    cargo: p.cargo ?? "",
    licencia: p.licencia ?? "",
    licenciaVence: p.licenciaVence ?? "",
    vehiculoHabitualId: p.vehiculoHabitual?.id ?? "",
    activo: p.activo,
  };
}

const esRolWeb = (rol: RolApi) => rol.web;
// Los roles con perfil móvil son los de operación (bodega y transporte): son los que necesitan ficha de personal.
const esRolMovil = (rol: RolApi) => rol.perfilMovil !== null;

/**
 * Solo propiedades del formulario: que lo obligatorio no esté vacío. Las reglas de negocio
 * (accesos y roles, RUT válido y único, correo único) las bloquea la API.
 * `ficha` va solo si la sección de la ficha está a la vista.
 */
function validar(f: Formulario, ficha: DatosFicha | null): Errores {
  const errores: Errores = {};
  if (!f.nombre.trim()) errores.nombre = "Ingresa el nombre completo.";
  // Solo que no esté vacío: el dígito verificador lo valida la API, que es la única implementación.
  if (!f.rut.trim()) errores.rut = "Ingresa el RUT.";
  if (!f.correo.trim()) errores.correo = "Ingresa el correo electrónico.";
  // La base exige el cargo en la ficha.
  if (ficha && !ficha.cargo.trim()) errores.cargo = "Ingresa el cargo.";
  return errores;
}

/** Advertencias que no impiden enviar: las reglas las aplica la API. */
function advertencias(f: Formulario, roles: RolApi[]) {
  const marcados = roles.filter((rol) => f.roles.includes(rol.nombre));
  return {
    // Basta un rol con `movil: true` (administrador cuenta); el perfil móvil es opcional.
    movilSinRol: f.accesoMovil && !marcados.some((rol) => rol.movil),
    webSinRol: f.accesoWeb && !marcados.some(esRolWeb),
    // Quitar el acceso no quita el rol: es quien deja el teléfono o la web por un tiempo y sigue con su cargo.
    perfilSinAcceso: !f.accesoMovil ? marcados.find(esRolMovil) : undefined,
    rolesWebSinAcceso: !f.accesoWeb && marcados.some(esRolWeb),
  };
}

interface EncabezadoSeccionProps {
  icono: NombreIcono;
  titulo: string;
  descripcion: string;
  tono: string;
}

function EncabezadoSeccion({ icono, titulo, descripcion, tono }: EncabezadoSeccionProps) {
  return (
    <div className="flex items-start gap-3">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tono}`}>
        <Icono nombre={icono} tamano={20} />
      </span>
      <div>
        <h2 className="text-base font-semibold text-ink">{titulo}</h2>
        <p className="text-xs text-text-secondary">{descripcion}</p>
      </div>
    </div>
  );
}

function Tarjeta({ children }: { children: ReactNode }) {
  return <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">{children}</section>;
}

interface ListaRolesProps {
  cargando: boolean;
  error: string | null;
  vacia: boolean;
  alReintentar: () => void;
  children: ReactNode;
}

function ListaRoles({ cargando, error, vacia, alReintentar, children }: ListaRolesProps) {
  if (cargando) return <p className="mt-5 text-sm text-text-secondary">Cargando roles...</p>;
  if (error) {
    return (
      <div className="mt-5 flex flex-col items-start gap-2">
        <p className="text-sm text-red-600 dark:text-red-400">No se pudo cargar la lista de roles: {error}</p>
        <Button type="button" variante="secundario" onClick={alReintentar}>
          Reintentar
        </Button>
      </div>
    );
  }
  if (vacia) return <p className="mt-5 text-sm text-text-secondary">No hay roles de este tipo.</p>;
  return <div className="mt-5 flex flex-col gap-4">{children}</div>;
}

export function CreacionUsuario() {
  return <FormularioUsuario />;
}

export function EdicionUsuario() {
  const { id } = useParams<{ id: string }>();
  return <FormularioUsuario key={id} usuarioId={id} />;
}

/** Sin `usuarioId` crea (POST); con él carga la persona y la modifica (PUT). */
function FormularioUsuario({ usuarioId }: { usuarioId?: string }) {
  const editando = usuarioId !== undefined;
  const navigate = useNavigate();
  const [formulario, setFormulario] = useState<Formulario>(FORMULARIO_INICIAL);
  const [original, setOriginal] = useState<Usuario | null>(null);
  const [cargandoUsuario, setCargandoUsuario] = useState(editando);
  const [errorUsuario, setErrorUsuario] = useState<string | null>(null);
  const [errores, setErrores] = useState<Errores>({});
  const [intentado, setIntentado] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [roles, setRoles] = useState<RolApi[]>([]);
  const [cargandoRoles, setCargandoRoles] = useState(true);
  const [errorRoles, setErrorRoles] = useState<string | null>(null);
  // La ficha de personal de la cuenta (null si no tiene) y lo que se edita de ella.
  const [ficha, setFicha] = useState<Persona | null>(null);
  const [datosFicha, setDatosFicha] = useState<DatosFicha>(FICHA_INICIAL);
  const [cargandoFicha, setCargandoFicha] = useState(editando);
  const [errorFicha, setErrorFicha] = useState<string | null>(null);
  const [vehiculos, setVehiculos] = useState<VehiculoApi[]>([]);

  async function cargarRoles() {
    setCargandoRoles(true);
    setErrorRoles(null);
    try {
      setRoles(await listarRolesApi());
    } catch (e) {
      setRoles([]);
      setErrorRoles(e instanceof Error ? e.message : "No se pudo cargar la lista de roles.");
    } finally {
      setCargandoRoles(false);
    }
  }

  const cargarUsuario = useCallback(async () => {
    if (!usuarioId) return;
    setCargandoUsuario(true);
    setErrorUsuario(null);
    try {
      const usuario = await obtenerUsuario(usuarioId);
      setOriginal(usuario);
      setFormulario(formularioDesdeUsuario(usuario));
    } catch (e) {
      setErrorUsuario(e instanceof Error ? e.message : "No se pudo cargar el usuario.");
    } finally {
      setCargandoUsuario(false);
    }
  }, [usuarioId]);

  const cargarFicha = useCallback(async () => {
    if (!usuarioId) return;
    setCargandoFicha(true);
    setErrorFicha(null);
    try {
      const encontrada = await obtenerFichaDeUsuario(usuarioId);
      setFicha(encontrada);
      setDatosFicha(encontrada ? datosDesdeFicha(encontrada) : FICHA_INICIAL);
    } catch (e) {
      setErrorFicha(mensajeDeError(e, {}, "No se pudo cargar la ficha de operación."));
    } finally {
      setCargandoFicha(false);
    }
  }, [usuarioId]);

  useEffect(() => {
    cargarRoles();
    // Para el camión habitual. Si no carga, el selector ofrece solo el que ya tenga.
    listarVehiculosApi(true).then(setVehiculos, () => {});
  }, []);

  useEffect(() => {
    cargarFicha();
  }, [cargarFicha]);

  useEffect(() => {
    cargarUsuario();
  }, [cargarUsuario]);

  const rolesWeb = roles.filter(esRolWeb);
  const rolesMovil = roles.filter(esRolMovil);
  // Roles que la persona ya tenía y que no caen en ninguna de las dos listas (sin web ni perfil móvil, o
  // que /v2/roles no devolvió). Se muestran porque el PUT reemplaza el conjunto: lo que se envía tiene
  // que verse. Salen de los roles originales para que la casilla no desaparezca al desmarcarla.
  const enAlgunaLista = (nombre: string) => [...rolesWeb, ...rolesMovil].some((rol) => rol.nombre === nombre);
  const otrosRoles = cargandoRoles || errorRoles ? [] : (original?.roles ?? []).filter((nombre) => !enAlgunaLista(nombre));

  /** La ficha se pide al marcar un rol de operación; si ya existe se muestra siempre, para poder editarla o desactivarla. */
  const pideFicha = (f: Formulario) => roles.some((rol) => esRolMovil(rol) && f.roles.includes(rol.nombre));
  const conFicha = (f: Formulario) => pideFicha(f) || ficha !== null;
  const necesitaFicha = pideFicha(formulario);
  const muestraFicha = conFicha(formulario);
  const esConductor = roles.some((rol) => rol.perfilMovil === PERFIL_CONDUCTOR && formulario.roles.includes(rol.nombre));

  function actualizar(cambios: Partial<Formulario>) {
    const siguiente = { ...formulario, ...cambios };
    setFormulario(siguiente);
    if (intentado) setErrores(validar(siguiente, conFicha(siguiente) ? datosFicha : null));
  }

  function actualizarFicha(cambios: Partial<DatosFicha>) {
    const siguiente = { ...datosFicha, ...cambios };
    setDatosFicha(siguiente);
    if (intentado) setErrores(validar(formulario, muestraFicha ? siguiente : null));
  }

  // Los accesos no arrastran a los roles: desmarcar uno conserva los roles marcados.
  function alternarAccesoWeb(activo: boolean) {
    actualizar({ accesoWeb: activo });
  }

  function alternarAccesoMovil(activo: boolean) {
    actualizar({ accesoMovil: activo });
  }

  const aviso = advertencias(formulario, roles);

  function alternarRol(nombre: string, marcado: boolean) {
    actualizar({ roles: marcado ? [...formulario.roles, nombre] : formulario.roles.filter((r) => r !== nombre) });
  }

  /** Una persona tiene a lo sumo un perfil móvil: marcar uno desmarca los demás. */
  function elegirRolMovil(nombre: string, marcado: boolean) {
    const sinPerfil = formulario.roles.filter((r) => !rolesMovil.some((rol) => rol.nombre === r));
    actualizar({ roles: marcado ? [...sinPerfil, nombre] : sinPerfil });
  }

  function limpiar() {
    setFormulario(original ? formularioDesdeUsuario(original) : FORMULARIO_INICIAL);
    setDatosFicha(ficha ? datosDesdeFicha(ficha) : FICHA_INICIAL);
    setErrores({});
    setIntentado(false);
    setErrorEnvio(null);
  }

  async function manejarEnvio(evento: FormEvent) {
    evento.preventDefault();
    setErrorEnvio(null);
    setIntentado(true);

    const nuevosErrores = validar(formulario, muestraFicha ? datosFicha : null);
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    const datos = {
      nombre: formulario.nombre,
      rut: formulario.rut,
      correo: formulario.correo,
      telefono: formulario.telefono,
      activo: formulario.estado === "activo",
      accesoWeb: formulario.accesoWeb,
      accesoMovil: formulario.accesoMovil,
      roles: formulario.roles,
    };

    // Sin rol de conductor el camión habitual no aplica: se borra si lo tenía.
    const fichaAGuardar = muestraFicha
      ? { ...datosFicha, vehiculoHabitualId: esConductor ? datosFicha.vehiculoHabitualId : "" }
      : null;

    /**
     * La ficha va después de la cuenta, en el mismo guardar: darla de alta aparte es lo que dejaba conductores
     * sin poder trabajar. Devuelve el aviso que haya que mostrar, o `fallo` si la ficha no se guardó.
     */
    async function guardarLaFicha(idCuenta: string): Promise<{ aviso?: string; fallo?: string }> {
      if (!fichaAGuardar) return {};
      try {
        const r = await guardarFicha(idCuenta, ficha?.id ?? null, fichaAGuardar);
        setFicha(r.ficha);
        return r.avisoHabitual ? { aviso: `Se guardó la ficha sin el camión habitual: ${r.avisoHabitual}` } : {};
      } catch (e) {
        return { fallo: mensajeDeError(e, {}, "No se pudo guardar la ficha de operación.") };
      }
    }

    setGuardando(true);
    try {
      if (usuarioId) {
        await modificarUsuario(usuarioId, datos);
        const r = await guardarLaFicha(usuarioId);
        if (r.fallo) {
          // La cuenta ya quedó: se queda en el formulario para reintentar (volver a guardar la cuenta no duplica nada).
          setErrorEnvio(`Los datos del usuario se guardaron, pero la ficha de operación no: ${r.fallo}`);
          return;
        }
        navigate(`/usuarios/${usuarioId}`, { state: { guardado: true, avisoFicha: r.aviso } });
        return;
      }
      const usuario = await crearUsuario(datos);
      const r = await guardarLaFicha(String(usuario.id));
      // Con o sin avisoCorreo la cuenta quedó creada: se sale del formulario para que nadie reintente
      // (el segundo intento respondería «ya existe ese correo»). Si la ficha falló, se avisa en el listado.
      const resultado: ResultadoAlta = {
        nombre: usuario.nombre,
        invitacionEnviada: usuario.claveEnviadaPorCorreo,
        avisoCorreo: usuario.avisoCorreo,
        avisoFicha: r.fallo
          ? `La cuenta quedó creada, pero la ficha de operación no: ${r.fallo} Complétala en Modificar usuario.`
          : r.aviso,
      };
      navigate("/usuarios", { state: { alta: resultado } });
    } catch (e) {
      // 409 (RUT o correo repetido) y 422 (RUT inválido, accesos sin rol) traen el motivo en el mensaje.
      const porDefecto = editando ? "No se pudo guardar el usuario." : "No se pudo crear el usuario.";
      setErrorEnvio(e instanceof ErrorApi ? e.mensajes.join(" ") : porDefecto);
    } finally {
      setGuardando(false);
    }
  }

  const titulo = editando ? "Modificar usuario" : "Creación de usuario";
  const volverA = editando ? `/usuarios/${usuarioId}` : "/usuarios";

  if (cargandoUsuario) return <p className="text-sm text-text-secondary">Cargando...</p>;

  if (errorUsuario) {
    return (
      <Card className="max-w-md">
        <p className="text-sm text-red-600 dark:text-red-400">No se pudo cargar el usuario: {errorUsuario}</p>
        <div className="mt-3 flex gap-3">
          <Button variante="secundario" onClick={cargarUsuario}>
            Reintentar
          </Button>
          <Link to="/usuarios" className="self-center text-sm text-link">
            Volver al listado
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={manejarEnvio} noValidate className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-ink">{titulo}</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {editando ? original?.nombre : "Administra accesos y perfiles de la plataforma"}
          </p>
        </div>
        <nav aria-label="Ruta de navegación" className="flex items-center gap-2 text-xs text-text-secondary">
          <Link to="/panel" className="hover:text-ink">Inicio</Link>
          <span aria-hidden="true">›</span>
          <Link to="/usuarios" className="hover:text-ink">Registro de usuarios</Link>
          {editando ? (
            <>
              <span aria-hidden="true">›</span>
              <Link to={volverA} className="hover:text-ink">{original?.nombre}</Link>
            </>
          ) : null}
          <span aria-hidden="true">›</span>
          <span className="text-ink">{titulo}</span>
        </nav>
      </div>

      <Tarjeta>
        <EncabezadoSeccion
          icono="usuario"
          titulo="Datos del usuario"
          descripcion={
            editando
              ? "La contraseña no se cambia desde aquí"
              : "La persona recibirá un correo para crear su contraseña la primera vez que entre"
          }
          tono="bg-primary/10 text-ink"
        />
        <hr className="my-4 border-border" />
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-3">
          <Input
            label="Nombre completo"
            requerido
            placeholder="Ej. Juan Pérez González"
            value={formulario.nombre}
            onChange={(e) => actualizar({ nombre: e.target.value })}
            error={errores.nombre}
          />
          <Input
            label="RUT"
            requerido
            placeholder="Ej. 12345678-9"
            value={formulario.rut}
            onChange={(e) => actualizar({ rut: e.target.value })}
            error={errores.rut}
          />
          <Input
            label="Correo electrónico"
            requerido
            type="email"
            placeholder="ejemplo@empresa.cl"
            value={formulario.correo}
            onChange={(e) => actualizar({ correo: e.target.value })}
            error={errores.correo}
          />
          <Input
            label="Teléfono"
            type="tel"
            placeholder="Ej. +56 9 1234 5678"
            value={formulario.telefono}
            onChange={(e) => actualizar({ telefono: e.target.value })}
          />
          <Select
            label="Estado"
            requerido
            value={formulario.estado}
            onChange={(e) => actualizar({ estado: e.target.value as Formulario["estado"] })}
            opciones={[
              { valor: "activo", etiqueta: "Activo" },
              { valor: "inactivo", etiqueta: "Inactivo" },
            ]}
          />
        </div>
      </Tarjeta>

      <div className="grid gap-6 lg:grid-cols-3">
        <Tarjeta>
          <EncabezadoSeccion
            icono="pantalla"
            titulo="Acceso a plataforma"
            descripcion="Selecciona dónde tendrá acceso el usuario"
            tono="bg-accent/15 text-accent"
          />
          <div className="mt-5 flex flex-col gap-4">
            <Checkbox label="Página web" checked={formulario.accesoWeb} onChange={(e) => alternarAccesoWeb(e.target.checked)} />
            <Checkbox label="App móvil" checked={formulario.accesoMovil} onChange={(e) => alternarAccesoMovil(e.target.checked)} />
          </div>
        </Tarjeta>

        <Tarjeta>
          <EncabezadoSeccion
            icono="movil"
            titulo="Rol app móvil"
            descripcion="Define el rol del usuario en la aplicación móvil"
            tono="bg-primary/10 text-ink"
          />
          <ListaRoles cargando={cargandoRoles} error={errorRoles} vacia={rolesMovil.length === 0} alReintentar={cargarRoles}>
            {rolesMovil.map((rol) => (
              <Checkbox
                key={rol.id}
                label={rol.nombre}
                title={rol.descripcion ?? undefined}
                checked={formulario.roles.includes(rol.nombre)}
                onChange={(e) => elegirRolMovil(rol.nombre, e.target.checked)}
              />
            ))}
          </ListaRoles>
          {aviso.perfilSinAcceso ? (
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
              Tiene el rol {aviso.perfilSinAcceso.nombre} pero no el acceso a la app móvil: conservará el rol, pero no
              podrá entrar a la app hasta que se le active el acceso.
            </p>
          ) : null}
          {aviso.movilSinRol ? (
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">Marcó App móvil pero no eligió un rol que la habilite.</p>
          ) : null}
        </Tarjeta>

        <Tarjeta>
          <EncabezadoSeccion
            icono="escudo"
            titulo="Permisos / roles página web"
            descripcion="Selecciona los módulos y roles a los que tendrá acceso"
            tono="bg-violet-100 text-violet-700"
          />
          <ListaRoles cargando={cargandoRoles} error={errorRoles} vacia={rolesWeb.length === 0} alReintentar={cargarRoles}>
            {rolesWeb.map((rol) => (
              <Checkbox
                key={rol.id}
                label={rol.nombre}
                title={rol.descripcion ?? undefined}
                checked={formulario.roles.includes(rol.nombre)}
                onChange={(e) => alternarRol(rol.nombre, e.target.checked)}
              />
            ))}
          </ListaRoles>
          {aviso.rolesWebSinAcceso ? (
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
              Tiene roles web pero no el acceso a la página web: los conservará, pero no podrá entrar a la web hasta
              que se le active el acceso.
            </p>
          ) : null}
          {aviso.webSinRol ? (
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">Marcó Página web pero no eligió un rol que la habilite.</p>
          ) : null}
        </Tarjeta>
      </div>

      {muestraFicha || cargandoFicha || errorFicha ? (
        <Tarjeta>
          <EncabezadoSeccion
            icono="usuario"
            titulo="Ficha de operación"
            descripcion="El nombre y el RUT se toman de los datos del usuario"
            tono="bg-accent/15 text-accent"
          />
          <hr className="my-4 border-border" />
          {cargandoFicha ? (
            <p className="text-sm text-text-secondary">Cargando ficha...</p>
          ) : errorFicha ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-sm text-red-600 dark:text-red-400">{errorFicha}</p>
              <Button type="button" variante="secundario" onClick={cargarFicha}>
                Reintentar
              </Button>
            </div>
          ) : (
            <>
              {!ficha ? (
                <p className="mb-4 text-xs text-text-secondary">
                  No tiene ficha: se crea al guardar. Sin ficha no se le pueden asignar rutas.
                </p>
              ) : null}
              {ficha && !necesitaFicha ? (
                <p className="mb-4 text-xs text-amber-700 dark:text-amber-300">
                  Ya no tiene un rol de operación de la app. La ficha se conserva; desmárcala como activa si ya no trabaja
                  en operación.
                </p>
              ) : null}
              <div className="grid gap-x-6 gap-y-4 md:grid-cols-3">
                <Input
                  label="Cargo"
                  requerido
                  placeholder="Ej. Conductor"
                  value={datosFicha.cargo}
                  onChange={(e) => actualizarFicha({ cargo: e.target.value })}
                  error={errores.cargo}
                />
                <Input
                  label="Licencia"
                  placeholder="Ej. A-2"
                  value={datosFicha.licencia}
                  onChange={(e) => actualizarFicha({ licencia: e.target.value })}
                />
                <Input
                  label="Vencimiento de la licencia"
                  type="date"
                  value={datosFicha.licenciaVence}
                  onChange={(e) => actualizarFicha({ licenciaVence: e.target.value })}
                />
                {esConductor ? (
                  <div className="flex flex-col gap-1">
                    <Select
                      label="Camión habitual"
                      value={datosFicha.vehiculoHabitualId}
                      onChange={(e) => actualizarFicha({ vehiculoHabitualId: e.target.value })}
                      opciones={[
                        { valor: "", etiqueta: "Sin camión habitual" },
                        // El que ya tiene se ofrece aunque la lista de camiones no haya cargado o no lo traiga.
                        ...(ficha?.vehiculoHabitual && !vehiculos.some((v) => String(v.id) === ficha.vehiculoHabitual!.id)
                          ? [{ valor: ficha.vehiculoHabitual.id, etiqueta: ficha.vehiculoHabitual.etiqueta }]
                          : []),
                        ...vehiculos.map((v) => ({ valor: String(v.id), etiqueta: v.etiqueta })),
                      ]}
                    />
                    <span className="text-xs text-text-secondary">
                      Solo se propone al crear una ruta. El camión que lleva es el de su ruta.
                    </span>
                  </div>
                ) : null}
              </div>
              {ficha ? (
                <div className="mt-4">
                  <Checkbox
                    label="Ficha activa"
                    checked={datosFicha.activo}
                    onChange={(e) => actualizarFicha({ activo: e.target.checked })}
                  />
                </div>
              ) : null}
            </>
          )}
        </Tarjeta>
      ) : null}

      {otrosRoles.length > 0 ? (
        <Tarjeta>
          <EncabezadoSeccion
            icono="escudo"
            titulo="Otros roles asignados"
            descripcion="Roles que la persona tiene y que hoy no sirven ni en la web ni como perfil de la app. Se conservan si quedan marcados."
            tono="bg-border/60 text-ink"
          />
          <div className="mt-5 flex flex-col gap-4">
            {otrosRoles.map((nombre) => (
              <Checkbox
                key={nombre}
                label={nombre}
                checked={formulario.roles.includes(nombre)}
                onChange={(e) => alternarRol(nombre, e.target.checked)}
              />
            ))}
          </div>
        </Tarjeta>
      ) : null}

      {errorEnvio ? <p className="text-sm text-red-600 dark:text-red-400">{errorEnvio}</p> : null}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-primary/5 p-4">
        <EncabezadoSeccion
          icono="guardar"
          titulo="Acciones"
          descripcion={
            editando
              ? "Los roles marcados reemplazan a todos los que tiene hoy"
              : "Guarda el usuario o limpia el formulario"
          }
          tono="bg-primary/10 text-ink"
        />
        <div className="flex flex-wrap items-center gap-3">
          {/* Sin la lista de roles no se ve qué se enviaría en `roles`; sin la ficha cargada, el PUT borraría lo que tiene. */}
          <Button
            type="submit"
            variante="acento"
            cargando={guardando}
            disabled={cargandoRoles || errorRoles !== null || cargandoFicha || errorFicha !== null}
          >
            <Icono nombre="guardar" tamano={18} />
            {editando ? "Guardar cambios" : "Guardar usuario"}
          </Button>
          <Button type="button" variante="secundario" onClick={limpiar} disabled={guardando}>
            <Icono nombre="papelera" tamano={18} />
            {editando ? "Deshacer cambios" : "Limpiar"}
          </Button>
          <Button type="button" variante="secundario" onClick={() => navigate(volverA)} disabled={guardando}>
            <Icono nombre="equis" tamano={18} />
            Cancelar
          </Button>
        </div>
      </div>
    </form>
  );
}
