import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { estadoSenal, MS_DESLIZAMIENTO, posicionIntermedia, textoUltimaSenal } from "../../lib/ubicacion";
import type { UbicacionCamion } from "../../types";

interface MapaCamionesProps {
  ubicaciones: UbicacionCamion[];
  /** Para mostrar la ruta junto a la patente en el globo; se busca por patente. */
  rutas?: Record<string, string>;
  /** Alto del mapa en CSS. */
  alto?: string;
  /** Patente del camión resaltado: el mapa se centra en él. */
  seleccionada?: string | null;
  /** Se llama al tocar un marcador (con su patente) o el fondo del mapa (con null). */
  onSeleccionar?: (patente: string | null) => void;
  /** Con `false`, tocar un marcador no abre el globo con datos: la selección la muestra quien usa el mapa. */
  conGlobo?: boolean;
  /** Dónde van los botones de zoom. */
  posicionZoom?: L.ControlPosition;
}

/** Centro de Santiago mientras no hay ningún camión que mostrar. */
const CENTRO_INICIAL: L.LatLngExpression = [-33.4489, -70.6693];

function encuadrar(mapa: L.Map, ubicaciones: UbicacionCamion[]): void {
  if (ubicaciones.length === 0) return;
  mapa.fitBounds(L.latLngBounds(ubicaciones.map((u) => [u.lat, u.lng] as L.LatLngTuple)), {
    padding: [40, 40],
    maxZoom: 14,
    animate: false,
  });
}

/** Con «reducir movimiento» activado en el sistema, el marcador salta directo a la posición nueva. */
const sinAnimacion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Lleva el marcador de donde se ve ahora a `hasta` en `MS_DESLIZAMIENTO`. Si llega otra posición a mitad de camino,
 * la animación nueva parte desde donde iba la anterior: no hay saltos. Devuelve con qué cancelarla.
 */
function deslizar(marcador: L.Marker, hasta: L.LatLng): () => void {
  const desde = marcador.getLatLng();
  if (desde.equals(hasta) || sinAnimacion()) {
    marcador.setLatLng(hasta);
    return () => {};
  }
  let cuadro = 0;
  const inicio = performance.now();
  const paso = (ahora: number) => {
    const t = (ahora - inicio) / MS_DESLIZAMIENTO;
    const { lat, lng } = posicionIntermedia(desde, hasta, t);
    marcador.setLatLng([lat, lng]);
    if (t < 1) cuadro = requestAnimationFrame(paso);
  };
  cuadro = requestAnimationFrame(paso);
  return () => cancelAnimationFrame(cuadro);
}

function crearIcono(ubicacion: UbicacionCamion, ahora: Date, seleccionado: boolean): L.DivIcon {
  const sinSenal = estadoSenal(ubicacion, ahora) === "sin_senal";
  const etiqueta = document.createElement("div");
  etiqueta.textContent = ubicacion.patente;
  // El traslado de medio ancho y alto deja la etiqueta centrada sobre la posición.
  etiqueta.className = `${seleccionado ? "ring-2 ring-white outline outline-2 outline-ruta " : ""}${sinSenal
    ? "w-max -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded border border-amber-600 bg-amber-100 px-1.5 py-0.5 text-[12px] font-bold text-amber-900 shadow"
    : "w-max -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded border border-ruta bg-asfalto px-1.5 py-0.5 text-[12px] font-bold text-white shadow"}`;
  return L.divIcon({ html: etiqueta, className: "", iconSize: undefined });
}

function contenidoGlobo(ubicacion: UbicacionCamion, ruta: string | undefined, ahora: Date): HTMLElement {
  const caja = document.createElement("div");
  const lineas = [
    ubicacion.patente,
    ruta ?? "",
    `Última señal: ${textoUltimaSenal(ubicacion, ahora)}`,
    ubicacion.velocidadKmh === null ? "" : `${Math.round(ubicacion.velocidadKmh)} km/h`,
  ].filter(Boolean);
  lineas.forEach((texto, i) => {
    const linea = document.createElement("div");
    linea.textContent = texto;
    if (i === 0) linea.style.fontWeight = "700";
    caja.appendChild(linea);
  });
  return caja;
}

/**
 * Mapa con la última posición de cada camión. Se dibuja una sola vez y las posiciones nuevas deslizan los marcadores
 * desde donde estaban (~1,5 s): el zoom y el encuadre que eligió la persona no se pierden en cada actualización.
 */
export function MapaCamiones({
  ubicaciones,
  rutas,
  alto = "420px",
  seleccionada = null,
  onSeleccionar,
  conGlobo = true,
  posicionZoom = "topleft",
}: MapaCamionesProps) {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const marcadoresRef = useRef(new Map<string, L.Marker>());
  /** La última posición recibida de cada camión; mientras el marcador se desliza, el que se ve va un poco atrás. */
  const destinosRef = useRef(new Map<string, L.LatLng>());
  const animacionesRef = useRef(new Map<string, () => void>());
  /** El mapa se reencuadra solo hasta que la persona lo mueve o le hace zoom. */
  const manualRef = useRef(false);
  const ubicacionesRef = useRef(ubicaciones);
  ubicacionesRef.current = ubicaciones;
  const onSeleccionarRef = useRef(onSeleccionar);
  onSeleccionarRef.current = onSeleccionar;

  useEffect(() => {
    const contenedor = contenedorRef.current;
    if (!contenedor) return;
    const mapa = L.map(contenedor, { center: CENTRO_INICIAL, zoom: 11, zoomControl: false });
    L.control.zoom({ position: posicionZoom }).addTo(mapa);
    mapa.on("click", () => onSeleccionarRef.current?.(null));
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
    }).addTo(mapa);
    mapaRef.current = mapa;
    const marcadores = marcadoresRef.current;
    const destinos = destinosRef.current;
    const animaciones = animacionesRef.current;

    // El contenedor puede cambiar de tamaño después de crear el mapa (el CSS de Leaflet llega con su paquete): sin
    // recalcularlo, el encuadre se hace con medidas viejas y los camiones quedan fuera de la vista.
    const observador = new ResizeObserver(() => {
      mapa.invalidateSize();
      if (!manualRef.current) encuadrar(mapa, ubicacionesRef.current);
    });
    observador.observe(contenedor);

    const marcarManual = () => {
      manualRef.current = true;
    };
    contenedor.addEventListener("wheel", marcarManual, { passive: true });
    contenedor.addEventListener("pointerdown", marcarManual);
    // Con el mapa enfocado, las flechas y +/- también lo mueven.
    contenedor.addEventListener("keydown", marcarManual);

    return () => {
      observador.disconnect();
      contenedor.removeEventListener("wheel", marcarManual);
      contenedor.removeEventListener("pointerdown", marcarManual);
      contenedor.removeEventListener("keydown", marcarManual);
      for (const cancelar of animaciones.values()) cancelar();
      animaciones.clear();
      mapa.remove();
      mapaRef.current = null;
      marcadores.clear();
      destinos.clear();
      manualRef.current = false;
    };
    // La posición de los botones de zoom no cambia con el mapa ya dibujado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa) return;
    const marcadores = marcadoresRef.current;
    const destinos = destinosRef.current;
    const animaciones = animacionesRef.current;
    const ahora = new Date();

    const vigentes = new Set(ubicaciones.map((u) => u.patente));
    for (const [patente, marcador] of marcadores) {
      if (!vigentes.has(patente)) {
        animaciones.get(patente)?.();
        animaciones.delete(patente);
        marcador.remove();
        marcadores.delete(patente);
        destinos.delete(patente);
      }
    }

    for (const u of ubicaciones) {
      const posicion = L.latLng(u.lat, u.lng);
      const esSeleccionada = u.patente === seleccionada;
      const icono = crearIcono(u, ahora, esSeleccionada);
      const globo = contenidoGlobo(u, rutas?.[u.patente], ahora);
      const existente = marcadores.get(u.patente);
      if (existente) {
        existente.setIcon(icono).setZIndexOffset(esSeleccionada ? 1000 : 0);
        if (conGlobo) existente.setPopupContent(globo);
        // Solo una posición nueva mueve el marcador: cambiar la selección o las rutas no reinicia el deslizamiento.
        if (!destinos.get(u.patente)?.equals(posicion)) {
          animaciones.get(u.patente)?.();
          animaciones.set(u.patente, deslizar(existente, posicion));
        }
      } else {
        const marcador = L.marker(posicion, { icon: icono, title: u.patente, zIndexOffset: esSeleccionada ? 1000 : 0 });
        if (conGlobo) marcador.bindPopup(globo);
        marcador.on("click", () => onSeleccionarRef.current?.(u.patente));
        marcadores.set(u.patente, marcador.addTo(mapa));
      }
      destinos.set(u.patente, posicion);
    }

    // Mientras nadie lo toque, el mapa sigue a los camiones; después se respeta lo que eligió la persona.
    if (!manualRef.current) encuadrar(mapa, ubicaciones);
  }, [ubicaciones, rutas, seleccionada, conGlobo]);

  // Al elegir un camión (desde la lista o el mapa) el mapa se centra en él y deja de reencuadrarse solo.
  useEffect(() => {
    const mapa = mapaRef.current;
    // Hacia donde va el camión, no hacia donde se ve a mitad del deslizamiento.
    const destino = seleccionada ? destinosRef.current.get(seleccionada) : undefined;
    if (!mapa || !destino) return;
    manualRef.current = true;
    mapa.flyTo(destino,Math.max(mapa.getZoom(), 14), { duration: 0.6 });
  }, [seleccionada]);

  // `isolate`: los paneles de Leaflet usan z-index altos y taparían la barra superior y la campana.
  return <div ref={contenedorRef} style={{ height: alto }} className="isolate w-full overflow-hidden rounded-lg border border-border" />;
}
