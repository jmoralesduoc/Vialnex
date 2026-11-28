import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import {
  DATOS_AVISOS_VACIOS,
  construirAvisos,
  fechaDesdeEstado,
  horasDesde,
  todoRevisado,
  type Aviso,
  type DatosAvisos,
} from "../../lib/avisosNegocio";
import { esBodeguero, ordenarVentasDespacho } from "../../lib/bodega";
import { fechaIso } from "../../lib/disponibilidad";
import { modulosDisponibles } from "../../routes/modulos";
import { cargarDatosAvisos } from "../../services/avisos.service";
import type { CamionOperacion } from "../../types";

const limpiarFlecha = (texto: string) => texto.replace(/\s*→\s*$/, "").trim();

/** «menos de 1 h», «2 h», «3 d»: lo que cabe en el chip de una etapa. */
function esperaCorta(horas: number): string {
  if (horas < 1) return "menos de 1 h";
  if (horas < 48) return `${Math.floor(horas)} h`;
  return `${Math.floor(horas / 24)} d`;
}

function plural(n: number, uno: string, varios: string): string {
  return n === 1 ? uno : varios;
}

type Grupo = "urgente" | "hoy" | "pendiente";

/**
 * Qué tan pronto hay que mirarlo: lo que ya falló o está en riesgo en la calle es urgente, lo demás con plazo
 * encima es para hoy y el resto son pendientes.
 */
function grupoDeAviso(aviso: Aviso): Grupo {
  if (aviso.nivel === "critico") return "urgente";
  if (aviso.area === "monitoreo" && aviso.etiqueta === "Atención") return "urgente";
  return aviso.nivel === "urgente" ? "hoy" : "pendiente";
}

const GRUPOS: { id: Grupo; etiqueta: string; punto: string; texto: string; fondo: string; icono: string }[] = [
  { id: "urgente", etiqueta: "Urgente", punto: "bg-critico", texto: "text-critico", fondo: "bg-critico/10", icono: "bg-critico/15 text-critico" },
  { id: "hoy", etiqueta: "Para hoy", punto: "bg-aviso", texto: "text-aviso", fondo: "bg-aviso/10", icono: "bg-aviso/15 text-aviso" },
  { id: "pendiente", etiqueta: "Pendientes", punto: "bg-text-secondary", texto: "text-text-secondary", fondo: "bg-papel", icono: "bg-papel text-text-secondary" },
];

type NombreIcono = "camion" | "reloj" | "check" | "ruta" | "bodega" | "documento" | "persona";

function iconoDeAviso(aviso: Aviso): NombreIcono {
  switch (aviso.area) {
    case "monitoreo":
      if (aviso.etiqueta === "Por cerrar") return "check";
      return aviso.etiqueta === "Atención" ? "reloj" : "camion";
    case "rutas":
      return "ruta";
    case "bodega":
      return "bodega";
    case "ventas":
      return "persona";
    default:
      return "documento";
  }
}

const TRAZOS: Record<NombreIcono, ReactNode> = {
  camion: (
    <>
      <path d="M1 4h14v12H1z" />
      <path d="M15 8h4.5l3 3.5V16H15z" />
      <circle cx="5.5" cy="18.5" r="2" />
      <circle cx="18" cy="18.5" r="2" />
    </>
  ),
  reloj: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  ruta: (
    <>
      <circle cx="6" cy="19" r="2.5" />
      <circle cx="18" cy="5" r="2.5" />
      <path d="M8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5" />
    </>
  ),
  bodega: (
    <>
      <path d="M3 11l9-8 9 8" />
      <path d="M5 10v10h14V10" />
      <path d="M10 20v-6h4v6" />
    </>
  ),
  documento: (
    <>
      <path d="M6 3h8l5 5v13H6z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h6" />
    </>
  ),
  persona: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
    </>
  ),
};

function Icono({ nombre }: { nombre: NombreIcono }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {TRAZOS[nombre]}
    </svg>
  );
}

type Tono = "critico" | "urgente" | "aviso" | "ok";

const CLASES_TONO: Record<Tono, { punto: string; texto: string }> = {
  critico: { punto: "bg-critico", texto: "text-critico" },
  urgente: { punto: "bg-urgente", texto: "text-urgente" },
  aviso: { punto: "bg-aviso", texto: "text-aviso" },
  ok: { punto: "bg-ruta", texto: "text-link" },
};

interface Etapa {
  clave: string;
  titulo: string;
  valor: number;
  texto: string;
  chip?: { tono: Tono; texto: string };
  destino: string;
  alerta?: boolean;
}

interface EstadoRuta {
  etiqueta: string;
  tono: Tono | "neutro";
  barra: string;
  nota?: string;
}

function estadoDeRuta(camion: CamionOperacion): EstadoRuta {
  if (camion.estado === "entregado") return { etiqueta: "Completa", tono: "ok", barra: "bg-ruta", nota: "falta cierre" };
  if (camion.estado === "en_bodega") return { etiqueta: "En bodega", tono: "neutro", barra: "bg-text-secondary" };
  if (camion.observaciones.length > 0) return { etiqueta: "En riesgo", tono: "urgente", barra: "bg-urgente" };
  return { etiqueta: "En ruta", tono: "ok", barra: "bg-ruta" };
}

const CLASES_INSIGNIA: Record<Tono | "neutro", string> = {
  critico: "bg-critico/15 text-critico",
  urgente: "bg-urgente/15 text-urgente",
  aviso: "bg-aviso/15 text-aviso",
  ok: "bg-ruta/15 text-link",
  neutro: "bg-papel text-text-secondary",
};

export function Panel() {
  const { sesion } = useAuth();
  const navigate = useNavigate();
  const [datos, setDatos] = useState<DatosAvisos>(DATOS_AVISOS_VACIOS);
  const [cargando, setCargando] = useState(true);
  const [fallo, setFallo] = useState(false);

  const modulosIds = useMemo(() => sesion?.usuario.modulos ?? [], [sesion]);
  const modulos = useMemo(() => modulosDisponibles(modulosIds), [modulosIds]);
  const hoyIso = useMemo(() => fechaIso(), []);

  useEffect(() => {
    if (!sesion || modulos.length === 0) {
      setCargando(false);
      return;
    }
    let vigente = true;
    setCargando(true);
    cargarDatosAvisos(modulosIds)
      .then((resultado) => {
        if (!vigente) return;
        setDatos(resultado.datos);
        setFallo(resultado.fallo);
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [sesion, modulos.length, modulosIds]);

  const esRolBodega = useMemo(() => (sesion ? esBodeguero(sesion.usuario.roles) : false), [sesion]);

  const avisos = useMemo(
    () =>
      sesion
        ? construirAvisos(datos, {
            modulos: modulosIds,
            usuarioId: sesion.usuario.id,
            esBodeguero: esRolBodega,
          })
        : [],
    [datos, modulosIds, sesion, esRolBodega],
  );

  const tiene = (id: string) => modulosIds.includes(id);

  // Un vendedor solo ve sus ventas sin orden; quien despacha ve la cola completa.
  const ventasVisibles = useMemo(() => {
    if (!sesion) return [];
    const base = tiene("ordenes")
      ? datos.ventas
      : tiene("ventas")
        ? datos.ventas.filter((v) => v.vendedorId === sesion.usuario.id)
        : [];
    return ordenarVentasDespacho(base);
  }, [datos.ventas, sesion, modulosIds]);

  const ordenesEnBodega = useMemo(() => {
    if (!sesion) return [];
    const enBodega = datos.ordenes.filter((o) => o.estado === "en_bodega");
    return esRolBodega && !tiene("ordenes")
      ? enBodega.filter((o) => o.asignadaA?.id === sesion.usuario.id)
      : enBodega;
  }, [datos.ordenes, sesion, esRolBodega, modulosIds]);

  // Las cinco etapas del recorrido de una venta, solo las que le tocan a la persona según sus módulos.
  const etapas = useMemo(() => {
    const items: Etapa[] = [];
    const ahora = new Date();

    if (tiene("ordenes") || tiene("ventas")) {
      const atrasadas = ventasVisibles.filter((v) => v.fechaDespacho && v.fechaDespacho < hoyIso).length;
      items.push({
        clave: "ventas",
        titulo: "Ventas",
        valor: ventasVisibles.length,
        texto: "sin orden de transporte",
        chip: atrasadas > 0 ? { tono: "urgente", texto: `${atrasadas} ${plural(atrasadas, "atrasada", "atrasadas")}` } : undefined,
        destino: tiene("ordenes") ? "/ordenes" : "/ventas",
      });
    }

    if (tiene("ordenes") || tiene("bodega") || tiene("rutas")) {
      const porConfirmar = ordenesEnBodega.filter(todoRevisado).length;
      items.push({
        clave: "bodega",
        titulo: "Bodega",
        valor: porConfirmar,
        texto: `${plural(porConfirmar, "orden", "órdenes")} por confirmar carga`,
        chip: porConfirmar > 0 ? { tono: "aviso", texto: "Lista para confirmar" } : undefined,
        destino: tiene("bodega") ? "/bodega" : tiene("ordenes") ? "/ordenes" : "/rutas",
      });
    }

    if (tiene("rutas")) {
      const sinRuta = datos.ordenes.filter((o) => !o.rutaCodigo);
      const espera = Math.max(0, ...sinRuta.map((o) => horasDesde(fechaDesdeEstado(o), ahora)));
      items.push({
        clave: "rutas",
        titulo: "Rutas",
        valor: sinRuta.length,
        texto: `${plural(sinRuta.length, "orden sin ruta asignada", "órdenes sin ruta asignada")}`,
        chip: sinRuta.length > 0 ? { tono: "aviso", texto: `Espera hace ${esperaCorta(espera)}` } : undefined,
        destino: "/rutas",
      });
    }

    if (tiene("monitoreo")) {
      const enRuta = datos.resumen?.camionesEnRuta ?? datos.operacion.filter((c) => c.estado === "en_ruta").length;
      const fallidas = datos.resumen?.entregasFallidas ?? 0;
      items.push({
        clave: "en-ruta",
        titulo: "En ruta",
        valor: enRuta,
        texto: plural(enRuta, "ruta en curso", "rutas en curso"),
        chip: fallidas > 0 ? { tono: "critico", texto: `${fallidas} ${plural(fallidas, "entrega fallida", "entregas fallidas")}` } : undefined,
        destino: "/monitoreo",
        alerta: fallidas > 0,
      });

      const porCerrar = datos.operacion.filter((c) => c.estado === "entregado").length;
      items.push({
        clave: "cierre",
        titulo: "Cierre",
        valor: porCerrar,
        texto: plural(porCerrar, "servicio por cerrar", "servicios por cerrar"),
        chip: porCerrar > 0 ? { tono: "ok", texto: "Entregó todo" } : undefined,
        destino: "/monitoreo",
      });
    }

    return items;
  }, [modulosIds, ventasVisibles, ordenesEnBodega, datos.ordenes, datos.resumen, datos.operacion, hoyIso]);

  if (!sesion) return null;

  if (modulos.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-tiza p-5">
        <p className="font-display text-[18px] font-bold text-ink">Su usuario no tiene módulos asignados.</p>
        <p className="mt-1 text-[15px] text-text-secondary">
          Avise al administrador para que le asigne los módulos que necesita.
        </p>
      </section>
    );
  }

  function ir(aviso: Aviso) {
    navigate(aviso.destino.ruta, aviso.destino.estado ? { state: aviso.destino.estado } : undefined);
  }

  const porGrupo = (grupo: Grupo) => avisos.filter((a) => grupoDeAviso(a) === grupo);
  const urgentes = porGrupo("urgente").length;
  const paraHoy = porGrupo("hoy").length;
  const conPlazo = urgentes + paraHoy;
  const primerAvisoId = avisos.length > 0 ? GRUPOS.map((g) => porGrupo(g.id)[0]).find(Boolean)?.id : undefined;

  const fechaHoy = new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "long" })
    .format(new Date())
    .replace(",", "");
  const fechaTexto = fechaHoy.charAt(0).toUpperCase() + fechaHoy.slice(1);

  const resumen = cargando
    ? "Consultando operación del día..."
    : avisos.length === 0
      ? "Todo al día: no tienes acciones pendientes."
      : null;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[32px] font-extrabold leading-tight text-ink">
            Hola, {sesion.usuario.nombre}
          </h1>
          <p className="mt-1 text-[15px] text-text-secondary">
            {fechaTexto} ·{" "}
            {resumen ?? (
              <>
                Tienes{" "}
                <strong className="font-semibold text-ink">
                  {urgentes} {plural(urgentes, "cosa urgente", "cosas urgentes")}
                </strong>{" "}
                y {paraHoy} para hoy
              </>
            )}
          </p>
        </div>

        {!cargando && conPlazo > 0 ? (
          <span className="inline-flex items-center gap-2 rounded-lg border border-urgente/40 bg-urgente/10 px-4 py-2 text-[13px] font-semibold text-urgente">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            {conPlazo} {plural(conPlazo, "pendiente", "pendientes")} con plazo encima
          </span>
        ) : null}
      </header>

      {fallo ? (
        <p role="alert" className="rounded-lg border-l-4 border-urgente bg-tiza px-4 py-3 text-[15px] text-ink">
          Algunos datos del día no se pudieron consultar; se muestra lo disponible.
        </p>
      ) : null}

      {etapas.length > 0 ? (
        <section aria-labelledby="titulo-operacion" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="titulo-operacion" className="font-display text-[18px] font-bold text-ink">
              Cómo va la operación
            </h2>
            <span className="text-[13px] text-text-secondary">Cada etapa abre su módulo</span>
          </div>

          <ol className="grid grid-cols-2 gap-3 lg:flex lg:items-stretch lg:gap-0">
            {etapas.map((etapa, i) => (
              <li key={etapa.clave} className="flex min-w-0 lg:flex-1 lg:items-stretch">
                {i > 0 ? (
                  <span className="hidden w-6 shrink-0 items-center justify-center text-text-secondary lg:flex" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </span>
                ) : null}
                <Link
                  to={etapa.destino}
                  className={`flex min-w-0 flex-1 flex-col gap-1 rounded-xl border p-4 transition-colors hover:border-ruta focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta ${
                    !cargando && etapa.alerta ? "border-critico/50 bg-critico/5" : "border-border bg-tiza"
                  }`}
                >
                  <span className="text-[13px] font-semibold uppercase tracking-wide text-text-secondary">
                    {i + 1} · {etapa.titulo}
                  </span>
                  <span className="font-display text-[32px] font-extrabold leading-none text-ink tabular-nums">
                    {cargando ? "—" : etapa.valor}
                  </span>
                  <span className="text-[15px] text-ink">{etapa.texto}</span>
                  {!cargando && etapa.chip ? (
                    <span className={`mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold ${CLASES_TONO[etapa.chip.tono].texto}`}>
                      <span className={`size-2 rounded-full ${CLASES_TONO[etapa.chip.tono].punto}`} aria-hidden="true" />
                      {etapa.chip.texto}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="titulo-acciones-dia" className="overflow-hidden rounded-xl border border-border bg-tiza">
          <div className="px-5 py-4">
            <h2 id="titulo-acciones-dia" className="font-display text-[20px] font-bold text-ink">
              Qué hacer ahora
            </h2>
            <p className="text-[13px] text-text-secondary">
              Empieza por arriba. Cada tarea tiene un solo botón que te lleva a resolverla.
            </p>
          </div>

          {cargando ? (
            <p className="border-t border-border px-5 py-4 text-[15px] text-text-secondary">
              Consultando operación del día...
            </p>
          ) : avisos.length === 0 ? (
            <p className="border-t border-border px-5 py-5 text-[15px] text-text-secondary">
              No tienes acciones pendientes en este momento.
            </p>
          ) : (
            GRUPOS.map((grupo) => {
              const delGrupo = porGrupo(grupo.id);
              if (delGrupo.length === 0) return null;
              return (
                <div key={grupo.id}>
                  <div className={`flex items-center gap-2 border-t border-border px-5 py-2 text-[13px] font-bold uppercase tracking-wide ${grupo.fondo} ${grupo.texto}`}>
                    <span className={`size-2 rounded-full ${grupo.punto}`} aria-hidden="true" />
                    {grupo.etiqueta} · {delGrupo.length}
                  </div>
                  <ul className="divide-y divide-border border-t border-border">
                    {delGrupo.map((aviso) => (
                      <li
                        key={aviso.id}
                        className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-4"
                      >
                        <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${grupo.icono}`}>
                          <Icono nombre={iconoDeAviso(aviso)} />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="font-display text-[16px] font-bold text-ink">
                            {aviso.titulo}
                            {aviso.subtitulo ? (
                              <span className="ml-2 text-[13px] font-normal text-text-secondary">{aviso.subtitulo}</span>
                            ) : null}
                          </p>
                          <p className="text-[13px] text-text-secondary">{aviso.detalle}</p>
                        </div>

                        <div className="flex shrink-0 items-center gap-4">
                          {aviso.progreso ? (
                            <span className="font-mono text-[13px] text-text-secondary tabular-nums">
                              {aviso.progreso.actual}/{aviso.progreso.total}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => ir(aviso)}
                            className={`min-w-32 rounded-lg px-4 py-2 text-[13px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta ${
                              aviso.id === primerAvisoId
                                ? "bg-ruta text-white hover:bg-ruta/90 dark:text-papel"
                                : grupo.id === "pendiente"
                                  ? "border border-border text-ink hover:border-ruta"
                                  : "border border-ruta text-link hover:bg-ruta/10"
                            }`}
                          >
                            {limpiarFlecha(aviso.accion)}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>

        <aside className="flex flex-col gap-6">
          {tiene("monitoreo") ? (
            <section aria-labelledby="titulo-rutas-hoy" className="rounded-xl border border-border bg-tiza p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="titulo-rutas-hoy" className="font-display text-[18px] font-bold text-ink">
                  Rutas de hoy
                </h2>
                <Link
                  to="/monitoreo"
                  className="text-[13px] font-semibold text-link underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
                >
                  Monitoreo →
                </Link>
              </div>

              {cargando ? (
                <p className="mt-3 text-[15px] text-text-secondary">Consultando rutas...</p>
              ) : datos.operacion.length === 0 ? (
                <p className="mt-3 text-[15px] text-text-secondary">Todavía no hay rutas en operación hoy.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border">
                  {datos.operacion.map((camion) => {
                    const estado = estadoDeRuta(camion);
                    const avance = camion.bultosTotales > 0 ? Math.round((camion.bultosEntregados / camion.bultosTotales) * 100) : 0;
                    return (
                      <li key={camion.patente} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-display text-[16px] font-bold text-ink tabular-nums">{camion.patente}</p>
                            <p className="text-[13px] text-text-secondary">{camion.ruta}</p>
                          </div>
                          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${CLASES_INSIGNIA[estado.tono]}`}>
                            {estado.etiqueta}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={`Avance de ${camion.patente}`}
                          aria-valuemin={0}
                          aria-valuemax={camion.bultosTotales}
                          aria-valuenow={camion.bultosEntregados}
                          className="mt-3 h-1.5 overflow-hidden rounded-full bg-border"
                        >
                          <div className={`h-full rounded-full ${estado.barra}`} style={{ width: `${avance}%` }} />
                        </div>
                        <p className="mt-2 text-[13px] text-text-secondary tabular-nums">
                          {camion.bultosEntregados} de {camion.bultosTotales} bultos
                          {estado.nota ? ` · ${estado.nota}` : ""}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : null}

          <section aria-labelledby="titulo-colores" className="rounded-xl border border-dashed border-border p-5">
            <h2 id="titulo-colores" className="font-display text-[16px] font-bold text-ink">
              Qué significa cada color
            </h2>
            <ul className="mt-3 flex flex-col gap-1.5 text-[15px] text-ink">
              {[
                { punto: "bg-critico", texto: "Rojo: algo falló, actúa ya" },
                { punto: "bg-urgente", texto: "Naranja: en riesgo o atrasado" },
                { punto: "bg-aviso", texto: "Amarillo: hay que hacerlo hoy" },
                { punto: "bg-ruta", texto: "Verde: todo bien o listo" },
              ].map((c) => (
                <li key={c.texto} className="flex items-center gap-2.5">
                  <span className={`size-2.5 rounded-full ${c.punto}`} aria-hidden="true" />
                  {c.texto}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
