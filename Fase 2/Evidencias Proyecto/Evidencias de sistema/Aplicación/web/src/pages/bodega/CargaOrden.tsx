import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { RespuestaBodegaApi } from "../../api/ordenes";
import type { VehiculoApi } from "../../api/vehiculos";
import { Button, Card, Input, Select, StatusChip } from "../../components/ui";
import { mensajeDeError } from "../../lib/erroresApi";
import { etiquetaEstadoPosicion, tonoEstadoPosicion } from "../../lib/estados";
import {
  confirmarCarga,
  elegirVehiculo,
  escanear,
  listarVehiculos,
  obtenerOrden,
  registrarIncidencia,
  revertirPosicion,
  subirFoto,
} from "../../services/ordenes.service";
import { urlDelServidor } from "../../api/cliente";
import type { DetalleOrden, OcupacionCamion, PosicionOrden } from "../../types";

interface Incidencia {
  posicion: PosicionOrden;
  tipo: "sin_stock" | "danada";
  /** URL que devolvió `POST /v2/archivos` al subir la foto; "" si no hay. */
  evidencia: string;
  observacion: string;
}

function textoOcupacion(c: OcupacionCamion): string {
  const partes = [
    c.capacidadKg ? `${Math.round(c.pesoKg)} de ${c.capacidadKg} kg (${c.porcentajePeso ?? 0} %)` : null,
    c.capacidadM3 ? `${c.volumenM3.toFixed(2)} de ${c.capacidadM3} m³ (${c.porcentajeVolumen ?? 0} %)` : null,
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(" · ") : "sin datos de capacidad";
}

interface CargaOrdenProps {
  ordenId: number;
  onCerrar: () => void;
  /** Avisa al listado que la orden cambió (avance, estado). */
  onCambio: () => void;
}

/**
 * La carga de una orden desde la web, con los mismos endpoints que usa la app móvil del bodeguero.
 * Las reglas (quién puede cargar, capacidad del camión, completa o parcial) las aplica la API.
 */
export function CargaOrden({ ordenId, onCerrar, onCambio }: CargaOrdenProps) {
  const [orden, setOrden] = useState<DetalleOrden | null>(null);
  const [vehiculos, setVehiculos] = useState<VehiculoApi[]>([]);
  const [vehiculoId, setVehiculoId] = useState("");
  const [codigo, setCodigo] = useState("");
  const [camion, setCamion] = useState<OcupacionCamion | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [incidencia, setIncidencia] = useState<Incidencia | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [correccion, setCorreccion] = useState<{ posicion: PosicionOrden; nota: string } | null>(null);

  const recargar = useCallback(async () => {
    try {
      const detalle = await obtenerOrden(ordenId);
      setOrden(detalle);
      setVehiculoId((actual) => actual || (detalle.vehiculoCarga ? String(detalle.vehiculoCarga.id) : ""));
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudo cargar la orden."));
    }
  }, [ordenId]);

  useEffect(() => {
    recargar();
    listarVehiculos()
      .then(setVehiculos)
      .catch((e: unknown) => setError(mensajeDeError(e, {}, "No se pudo cargar la lista de camiones.")));
  }, [recargar]);

  /** Cada operación de bodega devuelve el avance y la ocupación del camión; después se refresca el detalle. */
  async function operar(hacer: () => Promise<RespuestaBodegaApi>) {
    setError(null);
    setMensaje(null);
    setTrabajando(true);
    try {
      const respuesta = await hacer();
      setMensaje(respuesta.mensaje ?? null);
      if (respuesta.camion) setCamion(respuesta.camion);
      onCambio();
      return true;
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudo completar la operación."));
      return false;
    } finally {
      setTrabajando(false);
      await recargar();
      // El lector de códigos escribe donde esté el foco: se devuelve al campo después de cada operación.
      document.getElementById(`codigo-${ordenId}`)?.focus();
    }
  }

  async function alEscanear(evento: FormEvent) {
    evento.preventDefault();
    if (!codigo.trim()) return;
    const leido = codigo;
    setCodigo("");
    await operar(() => escanear(ordenId, leido));
  }

  /** La foto se sube apenas se elige; la `url` que devuelve la API es la que va como `evidencia_url`. */
  async function adjuntarFoto(archivo: File) {
    setErrorFoto(null);
    setSubiendo(true);
    try {
      const { url } = await subirFoto(archivo);
      setIncidencia((actual) => (actual ? { ...actual, evidencia: url } : actual));
    } catch (e) {
      setErrorFoto(mensajeDeError(e, {}, "No se pudo subir la foto."));
    } finally {
      setSubiendo(false);
    }
  }

  async function guardarIncidencia() {
    if (!incidencia) return;
    const { posicion, tipo, evidencia, observacion } = incidencia;
    const ok = await operar(() =>
      registrarIncidencia(ordenId, posicion.id, {
        tipo,
        ...(evidencia ? { evidencia_url: evidencia } : {}),
        ...(observacion.trim() ? { observacion: observacion.trim() } : {}),
      }),
    );
    if (ok) setIncidencia(null);
  }

  async function guardarCorreccion() {
    if (!correccion) return;
    const ok = await operar(() => revertirPosicion(ordenId, correccion.posicion.id, correccion.nota.trim()));
    if (ok) setCorreccion(null);
  }

  if (!orden) {
    return (
      <Card>
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : <p className="text-sm">Cargando...</p>}
      </Card>
    );
  }

  const enBodega = orden.estado === "en_bodega";
  const pendientes = orden.posiciones.filter((p) => p.estado === "pendiente");

  return (
    <Card
      titulo={`Cargar ${orden.codigo}`}
      acciones={
        <Button variante="fantasma" onClick={onCerrar}>
          Cerrar
        </Button>
      }
    >
      <p className="text-sm text-text-secondary">
        {orden.guias.map((g) => `${g.destinatario || g.cliente} · ${g.comuna ?? ""}`).join(" / ")} ·{" "}
        {orden.asignadaA ? `asignada a ${orden.asignadaA.nombre}` : "sin asignar"} ·{" "}
        <Link to={`/ordenes/${orden.id}`} className="text-link">
          ver detalle
        </Link>
      </p>
      <p className="mt-1 text-sm text-ink">
        {orden.avance.cargadas} de {orden.avance.posiciones} posiciones · {orden.avance.bultosCargados} de{" "}
        {orden.avance.bultos} bultos
        {orden.avance.excluidas > 0 ? ` · ${orden.avance.excluidas} con incidencia` : ""}
      </p>

      {!enBodega ? (
        <p className="mt-3 text-sm text-text-secondary">Esta orden ya salió de bodega: no admite cambios.</p>
      ) : (
        <>
          <div className="mt-4 grid items-end gap-3 md:grid-cols-[1fr_auto]">
            <Select
              label="Camión de la carga"
              value={vehiculoId}
              onChange={(e) => setVehiculoId(e.target.value)}
              opciones={[
                { valor: "", etiqueta: "Selecciona un camión", deshabilitada: true },
                ...vehiculos.map((v) => ({ valor: String(v.id), etiqueta: v.etiqueta })),
              ]}
            />
            <Button
              variante="secundario"
              disabled={!vehiculoId || trabajando || String(orden.vehiculoCarga?.id ?? "") === vehiculoId}
              onClick={() => operar(() => elegirVehiculo(ordenId, Number(vehiculoId)))}
            >
              {orden.vehiculoCarga ? "Cambiar camión" : "Usar este camión"}
            </Button>
          </div>
          <p className="mt-1 text-xs text-text-secondary">
            {orden.vehiculoCarga
              ? `Cargando en ${orden.vehiculoCarga.patente}${camion ? `: ${textoOcupacion(camion)}` : ""}.`
              : "Elige el camión antes de escanear: cada escaneo comprueba que la carga quepa."}
          </p>

          <form onSubmit={alEscanear} className="mt-4 grid items-end gap-3 md:grid-cols-[1fr_auto]">
            <Input
              id={`codigo-${ordenId}`}
              label="Código de barras"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="Escanea o escribe el código y presiona Enter"
              autoFocus
            />
            <Button type="submit" disabled={!codigo.trim() || trabajando}>
              Registrar
            </Button>
          </form>
        </>
      )}

      {mensaje ? <p className="mt-3 text-sm text-green-700 dark:text-green-400">{mensaje}</p> : null}
      {error ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
        {orden.posiciones.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm">
            <div className="min-w-0">
              <p className="text-ink">
                {p.descripcion} · {p.cantidadBultos} bulto(s)
              </p>
              <p className="font-mono text-xs text-text-secondary">{p.codigoBarras}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusChip texto={etiquetaEstadoPosicion(p.estado)} tono={tonoEstadoPosicion(p.estado)} />
              {enBodega && p.estado === "pendiente" ? (
                <Button
                  variante="fantasma"
                  onClick={() => {
                    setCorreccion(null);
                    setIncidencia({ posicion: p, tipo: "sin_stock", evidencia: "", observacion: "" });
                  }}
                >
                  Incidencia
                </Button>
              ) : null}
              {enBodega && p.estado !== "pendiente" ? (
                <Button
                  variante="fantasma"
                  onClick={() => {
                    setIncidencia(null);
                    setCorreccion({ posicion: p, nota: "" });
                  }}
                >
                  Corregir
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      {correccion ? (
        <div className="mt-4 rounded-lg border border-border p-3">
          <p className="text-sm font-medium text-ink">
            Corregir {correccion.posicion.descripcion} ({etiquetaEstadoPosicion(correccion.posicion.estado).toLowerCase()})
          </p>
          <p className="mt-1 text-xs text-text-secondary">
            Vuelve a quedar pendiente para escanearla otra vez. La marca anterior y esta nota quedan en el historial.
          </p>
          <div className="mt-2">
            <Input
              label="Nota"
              requerido
              placeholder="Ej. Se encontró el producto en otra estantería"
              value={correccion.nota}
              onChange={(e) => setCorreccion({ ...correccion, nota: e.target.value })}
            />
          </div>
          <div className="mt-3 flex gap-3">
            <Button onClick={guardarCorreccion} cargando={trabajando} disabled={!correccion.nota.trim()}>
              Volver a pendiente
            </Button>
            <Button variante="secundario" onClick={() => setCorreccion(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {incidencia ? (
        <div className="mt-4 rounded-lg border border-border p-3">
          <p className="text-sm font-medium text-ink">Incidencia en {incidencia.posicion.descripcion}</p>
          <div className="mt-2 grid gap-3 md:grid-cols-3">
            <Select
              label="Tipo"
              value={incidencia.tipo}
              onChange={(e) => setIncidencia({ ...incidencia, tipo: e.target.value as Incidencia["tipo"] })}
              opciones={[
                { valor: "sin_stock", etiqueta: "Sin stock" },
                { valor: "danada", etiqueta: "Dañada" },
              ]}
            />
            <div className="flex flex-col gap-1">
              <label htmlFor={`foto-${incidencia.posicion.id}`} className="text-sm font-medium text-ink">
                Foto
              </label>
              <input
                id={`foto-${incidencia.posicion.id}`}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                disabled={subiendo}
                onChange={(e) => {
                  const archivo = e.target.files?.[0];
                  if (archivo) void adjuntarFoto(archivo);
                  e.target.value = "";
                }}
                className="text-sm text-ink file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm"
              />
              {subiendo ? <span className="text-xs text-text-secondary">Subiendo foto...</span> : null}
              {incidencia.evidencia ? (
                <a href={urlDelServidor(incidencia.evidencia)} target="_blank" rel="noreferrer" className="inline-block">
                  <img src={urlDelServidor(incidencia.evidencia)} alt="Foto adjunta" className="mt-1 h-20 rounded border border-border object-cover" />
                </a>
              ) : null}
            </div>
            <Input
              label="Observación"
              value={incidencia.observacion}
              onChange={(e) => setIncidencia({ ...incidencia, observacion: e.target.value })}
            />
          </div>
          {errorFoto ? <p className="mt-2 text-xs text-red-600 dark:text-red-400">{errorFoto}</p> : null}
          {incidencia.tipo === "danada" && !incidencia.evidencia ? (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Para un bulto dañado la API pide una foto.</p>
          ) : null}
          <div className="mt-3 flex gap-3">
            <Button onClick={guardarIncidencia} cargando={trabajando} disabled={subiendo}>
              Registrar incidencia
            </Button>
            <Button variante="secundario" onClick={() => setIncidencia(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {enBodega ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-text-secondary">
            {pendientes.length > 0
              ? `Quedan ${pendientes.length} posiciones sin revisar.`
              : "Todas revisadas. Si alguna tuvo incidencia, la carga se cierra como parcial."}
          </p>
          <Button onClick={() => operar(() => confirmarCarga(ordenId))} cargando={trabajando}>
            Confirmar carga
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
