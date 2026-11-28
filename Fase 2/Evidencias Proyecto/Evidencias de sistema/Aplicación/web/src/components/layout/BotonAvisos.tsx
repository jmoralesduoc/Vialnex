import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import {
  DATOS_AVISOS_VACIOS,
  ETIQUETA_AREA_AVISO,
  ORDEN_AREAS_AVISO,
  construirAvisos,
  nivelMaximo,
  type Aviso,
  type DatosAvisos,
} from "../../lib/avisosNegocio";
import { clasificarAvisos, guardarMarcas, leerMarcas, marcar, restaurar, type MarcasAvisos } from "../../lib/avisosEstado";
import { esBodeguero } from "../../lib/bodega";
import { cargarDatosAvisos } from "../../services/avisos.service";
import { Icono } from "../ui/Icono";
import { useFlotante } from "../ui/useFlotante";

/** Quien tiene alguno de estos módulos recibe los avisos de lo que le toca hacer en ellos. */
const MODULOS_CON_AVISOS = ["ventas", "ordenes", "bodega", "rutas", "monitoreo", "flota", "mantenimiento"];

/** Cada cuánto se vuelven a calcular mientras la página está abierta. */
const MS_ACTUALIZACION = 60_000;

const limpiarFlecha = (texto: string) => texto.replace(/\s*→\s*$/, "").trim();

/**
 * Campana de la barra superior: reúne lo que está esperando que la persona haga algo (según sus módulos).
 * Usa la misma gramática que el resto del sistema: cifra, etiqueta y `urgente` solo donde hay plazo encima.
 */
export function BotonAvisos() {
  const { sesion } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState<DatosAvisos>(DATOS_AVISOS_VACIOS);
  const [fallo, setFallo] = useState(false);
  const [reloj, setReloj] = useState(0);
  const usuarioId = sesion?.usuario.id;
  const [marcas, setMarcas] = useState<MarcasAvisos>(() => (usuarioId ? leerMarcas(usuarioId) : {}));
  const disparadorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const modulos = useMemo(() => sesion?.usuario.modulos ?? [], [sesion]);
  const tieneAcceso = MODULOS_CON_AVISOS.some((m) => modulos.includes(m));

  function cerrar(devolverFoco = false) {
    setAbierto(false);
    if (devolverFoco) disparadorRef.current?.focus();
  }

  useEffect(() => {
    if (!tieneAcceso) return;
    const intervalo = setInterval(() => setReloj((n) => n + 1), MS_ACTUALIZACION);
    return () => clearInterval(intervalo);
  }, [tieneAcceso]);

  useEffect(() => {
    if (!tieneAcceso) return;
    let vigente = true;
    cargarDatosAvisos(modulos).then((resultado) => {
      if (!vigente) return;
      setDatos(resultado.datos);
      setFallo(resultado.fallo);
    });
    return () => {
      vigente = false;
    };
  }, [tieneAcceso, modulos, pathname, abierto, reloj]);

  const avisos = useMemo(
    () =>
      sesion
        ? construirAvisos(datos, {
            modulos,
            usuarioId: sesion.usuario.id,
            esBodeguero: esBodeguero(sesion.usuario.roles),
          })
        : [],
    [datos, modulos, sesion],
  );
  const { visibles, descartados } = useMemo(() => clasificarAvisos(avisos, marcas), [avisos, marcas]);
  const posicion = useFlotante(abierto, cerrar, disparadorRef, panelRef);

  function cambiarMarcas(siguiente: MarcasAvisos) {
    setMarcas(siguiente);
    if (usuarioId) guardarMarcas(usuarioId, siguiente);
  }

  function ir(aviso: Aviso) {
    cambiarMarcas(marcar(marcas, aviso, "visto"));
    cerrar();
    navigate(aviso.destino.ruta, aviso.destino.estado ? { state: aviso.destino.estado } : undefined);
  }

  if (!tieneAcceso) return null;

  // El contador cuenta solo lo que la persona todavía no ha visto.
  const nuevos = visibles.filter((v) => !v.visto).map((v) => v.aviso);
  const peor = nivelMaximo(nuevos);
  const hayUrgente = peor === "critico" || peor === "urgente";
  const etiqueta =
    nuevos.length > 0 ? `Avisos: ${nuevos.length} ${nuevos.length === 1 ? "pendiente" : "pendientes"}` : "Avisos";
  const areasConAvisos = ORDEN_AREAS_AVISO.filter((area) => visibles.some((v) => v.aviso.area === area));

  return (
    <>
      <button
        ref={disparadorRef}
        type="button"
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        aria-label={etiqueta}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        title={etiqueta}
        className="relative inline-flex h-8 w-8 items-center justify-center border border-white/20 bg-white/5 text-white transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ruta"
      >
        <Icono nombre="campana" tamano={16} strokeWidth={2} />
        {nuevos.length > 0 ? (
          <span
            data-testid="contador-avisos"
            className={`absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center px-1 font-display text-[11px] font-bold leading-none tabular-nums ${
              hayUrgente ? "bg-urgente text-white" : "bg-ruta text-white"
            }`}
          >
            {nuevos.length}
          </span>
        ) : null}
      </button>

      {abierto
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label="Avisos"
              style={{ top: posicion?.top ?? 0, left: posicion?.left ?? 0, visibility: posicion ? "visible" : "hidden" }}
              className="fixed z-[60] max-h-[75vh] w-[min(28rem,calc(100vw-1rem))] overflow-y-auto border border-border bg-tiza shadow-lg"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-asfalto px-4 py-3 text-white">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-[24px] font-extrabold leading-none tabular-nums">
                    {nuevos.length}
                  </span>
                  <span className="text-[13px] text-white/80">
                    {nuevos.length === 1 ? "pendiente operativo" : "pendientes operativos"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => cerrar(true)}
                  aria-label="Cerrar avisos"
                  className="p-1 text-white/75 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-ruta"
                >
                  <Icono nombre="equis" tamano={16} />
                </button>
              </div>

              <div className="divide-y divide-border">
                {visibles.length === 0 ? (
                  <p className="p-4 text-[15px] text-text-secondary">
                    {fallo ? "No se pudieron cargar los avisos." : "Sin avisos: no tienes nada pendiente."}
                  </p>
                ) : (
                  areasConAvisos.map((area) => (
                    <section key={area} aria-label={ETIQUETA_AREA_AVISO[area]}>
                      <h3 className="bg-papel px-4 py-1.5 text-[13px] font-semibold text-text-secondary">
                        {ETIQUETA_AREA_AVISO[area]}
                      </h3>
                      <ul className="divide-y divide-border">
                        {visibles
                          .filter((v) => v.aviso.area === area)
                          .map(({ aviso, visto }) => {
                            const esUrgente = aviso.nivel === "critico" || aviso.nivel === "urgente";
                            return (
                              <li key={aviso.id}>
                                <button
                                  type="button"
                                  data-nivel={aviso.nivel}
                                  onClick={() => ir(aviso)}
                                  className={`block w-full px-4 pt-3 text-left text-[15px] hover:bg-papel/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ruta ${
                                    visto ? "opacity-60" : ""
                                  }`}
                                >
                                  <span className="flex items-baseline justify-between gap-2">
                                    <span className="font-display text-[15px] font-bold text-ink">{aviso.titulo}</span>
                                    <span
                                      className={`shrink-0 text-[13px] font-semibold ${
                                        esUrgente ? "text-urgente" : "text-text-secondary"
                                      }`}
                                    >
                                      {aviso.etiqueta}
                                    </span>
                                  </span>
                                  {aviso.subtitulo ? (
                                    <span className="block text-[13px] text-text-secondary">{aviso.subtitulo}</span>
                                  ) : null}
                                  <span className="mt-1 block text-[13px] text-text-secondary">{aviso.detalle}</span>
                                  <span className="mt-1.5 flex items-center justify-between text-[13px]">
                                    <span className="font-semibold text-link">{limpiarFlecha(aviso.accion)} ▸</span>
                                    {aviso.progreso ? (
                                      <span className="font-mono text-text-secondary tabular-nums">
                                        {aviso.progreso.actual}/{aviso.progreso.total}
                                      </span>
                                    ) : null}
                                  </span>
                                </button>
                                <div className="flex items-center justify-between px-4 pb-2 pt-0.5 text-[13px]">
                                  <span className="text-text-secondary">{visto ? "Visto" : ""}</span>
                                  <button
                                    type="button"
                                    onClick={() => cambiarMarcas(marcar(marcas, aviso, "descartado"))}
                                    aria-label={`Descartar aviso: ${aviso.titulo}`}
                                    className="text-text-secondary underline hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ruta"
                                  >
                                    Descartar
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                      </ul>
                    </section>
                  ))
                )}
                {descartados.length > 0 ? (
                  <div className="px-4 py-2 text-[13px]">
                    <button
                      type="button"
                      onClick={() => cambiarMarcas(restaurar(marcas, descartados))}
                      className="text-link underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ruta"
                    >
                      Restaurar {descartados.length} {descartados.length === 1 ? "descartado" : "descartados"}
                    </button>
                  </div>
                ) : null}
                {fallo && visibles.length > 0 ? (
                  <p className="px-4 py-2 text-[13px] text-urgente">
                    Algunos avisos no se pudieron cargar; puede que falte alguno.
                  </p>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
