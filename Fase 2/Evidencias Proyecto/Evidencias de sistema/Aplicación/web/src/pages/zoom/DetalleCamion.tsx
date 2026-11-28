import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { urlDelServidor } from "../../api/cliente";
import { TarjetaUbicacion } from "../../components/mapa/TarjetaUbicacion";
import { BarrasHorizontales, Card, StatusChip, Table } from "../../components/ui";
import { useUbicaciones } from "../../hooks/useUbicaciones";
import type { ColumnaTabla } from "../../components/ui/Table";
import { tonoEstadoIndisponibilidad } from "../../lib/disponibilidad";
import { mensajeDeError } from "../../lib/erroresApi";
import {
  ETIQUETA_ESTADO_VENCIMIENTO,
  textoVencimiento,
  tonoEstadoCamion,
  tonoEstadoVencimiento,
} from "../../lib/flota";
import { formatearFecha, formatearFechaHora } from "../../lib/formato";
import { ultimoAvisoPorProveedor } from "../../lib/avisos";
import { armarFicha, type FichaCamion } from "../../lib/zoom";
import { listarIndisponibilidades } from "../../services/disponibilidad.service";
import { resultadoParada, tonoEstadoRuta } from "../../lib/estados";
import { listarCamiones } from "../../services/flota.service";
import { listarCamionesOperacion } from "../../services/monitoreo.service";
import { listarAvisos, listarProveedores } from "../../services/proveedores.service";
import { listarRutas, obtenerRuta } from "../../services/rutas.service";
import {
  ETIQUETA_ESTADO_CAMION,
  ETIQUETA_ESTADO_INDISPONIBILIDAD,
  ETIQUETA_ESTADO_RUTA,
  ETIQUETA_MEDIO_AVISO,
  ETIQUETA_MOTIVO_INDISPONIBILIDAD,
  type AvisoProveedor,
  type DetalleRuta,
  type Indisponibilidad,
  type ParadaRuta,
} from "../../types";

interface Cargado {
  ficha: FichaCamion;
  ultimoAviso: AvisoProveedor | undefined;
  /** Las paradas de la ruta actual: el listado de rutas solo trae cuántas son. */
  detalleRuta: DetalleRuta | null;
}

export function DetalleCamion() {
  const { id } = useParams<{ id: string }>();
  const [cargado, setCargado] = useState<Cargado | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const { ubicaciones, origen, cargado: ubicacionesCargadas, fallo: falloUbicacion } = useUbicaciones();

  useEffect(() => {
    Promise.all([
      listarCamiones(),
      listarRutas(),
      listarCamionesOperacion(),
      listarIndisponibilidades(),
      listarProveedores(),
      listarAvisos(),
    ])
      .then(async ([camiones, rutas, operacion, indisponibilidades, proveedores, avisos]) => {
        const camion = camiones.find((c) => c.id === id);
        if (!camion) {
          setError("Camión no encontrado.");
          return;
        }
        const ficha = armarFicha(camion, { rutas, operacion, indisponibilidades, proveedores });
        setCargado({
          ficha,
          ultimoAviso: camion.proveedorId ? ultimoAvisoPorProveedor(avisos).get(camion.proveedorId) : undefined,
          detalleRuta: ficha.rutaActual ? await obtenerRuta(ficha.rutaActual.id).catch(() => null) : null,
        });
      })
      .catch((e) => setError(mensajeDeError(e, {}, "No se pudo cargar el camión.")))
      .finally(() => setCargando(false));
  }, [id]);

  if (cargando) return <p className="text-sm text-text-secondary">Cargando...</p>;

  if (!cargado) {
    return (
      <Card className="max-w-md">
        <p className="text-sm text-red-600 dark:text-red-400">{error || "Camión no encontrado."}</p>
        <Link to="/zoom-camiones" className="mt-2 inline-block text-sm text-link">
          Volver a Zoom de camiones
        </Link>
      </Card>
    );
  }

  const { ficha, ultimoAviso, detalleRuta } = cargado;
  const { camion, proveedor, conductor, rutaActual, operacion } = ficha;
  const hayDocumentoPendiente = ficha.documentos.some((d) => d.estado !== null && d.estado !== "vigente");

  const columnasParadas: ColumnaTabla<ParadaRuta>[] = [
    { encabezado: "#", render: (p) => p.secuencia },
    { encabezado: "Orden", className: "whitespace-nowrap", render: (p) => p.orden.codigo },
    { encabezado: "Destinatario", render: (p) => p.destinatario ?? "—" },
    { encabezado: "Comuna", render: (p) => p.comuna ?? "—" },
    {
      encabezado: "Resultado",
      render: (p) => {
        const r = resultadoParada(p);
        return <StatusChip texto={r.texto} tono={r.tono} />;
      },
    },
  ];

  const columnasHistorial: ColumnaTabla<Indisponibilidad>[] = [
    { encabezado: "Motivo", render: (i) => ETIQUETA_MOTIVO_INDISPONIBILIDAD[i.motivo] },
    { encabezado: "Detalle", render: (i) => <span className="block max-w-xs">{i.detalle || "—"}</span> },
    {
      encabezado: "Fechas",
      className: "whitespace-nowrap",
      render: (i) => (
        <div className="flex flex-col text-xs">
          <span>Desde: {formatearFecha(i.desde)}</span>
          {i.hasta ? (
            <span className="text-text-secondary">Volvió: {formatearFecha(i.hasta)}</span>
          ) : i.regresoEstimado ? (
            <span className="text-text-secondary">Regreso estimado: {formatearFecha(i.regresoEstimado)}</span>
          ) : null}
        </div>
      ),
    },
    {
      encabezado: "Estado",
      render: (i) => (
        <StatusChip texto={ETIQUETA_ESTADO_INDISPONIBILIDAD[i.estado]} tono={tonoEstadoIndisponibilidad(i.estado)} />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to="/zoom-camiones" className="text-sm text-link hover:underline">
          ← Volver a Zoom de camiones
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold text-ink">{camion.etiqueta}</h1>
          <StatusChip texto={ETIQUETA_ESTADO_CAMION[ficha.estado]} tono={tonoEstadoCamion(ficha.estado)} />
        </div>
        <p className="text-sm text-text-secondary">
          {proveedor?.nombre ?? "Sin proveedor"} · capacidad{" "}
          {[camion.capacidadKg ? `${camion.capacidadKg} kg` : null, camion.capacidadM3 ? `${camion.capacidadM3} m³` : null]
            .filter(Boolean)
            .join(" · ") || "sin datos"}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card titulo="Conductor">
          {conductor ? (
            <p className="text-sm text-ink">{conductor.nombre}, según la ruta {rutaActual?.codigo}.</p>
          ) : (
            <p className="text-sm text-text-secondary">Sin ruta abierta, así que no tiene conductor: lo define cada ruta.</p>
          )}
        </Card>

        <Card titulo="Proveedor">
          {proveedor ? (
            <dl className="grid gap-2 text-sm">
              <div>
                <dt className="text-text-secondary">Contacto</dt>
                <dd className="text-ink">{proveedor.contacto || "—"}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Correo y teléfono</dt>
                <dd className="text-ink">{[proveedor.correo, proveedor.telefono].filter(Boolean).join(" · ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Último aviso por documentos</dt>
                <dd className="text-ink">
                  {ultimoAviso
                    ? `${formatearFechaHora(ultimoAviso.fecha)}, por ${ETIQUETA_MEDIO_AVISO[ultimoAviso.medio]}`
                    : "Sin avisos"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-text-secondary">Sin proveedor registrado.</p>
          )}
        </Card>
      </div>

      {rutaActual?.estado === "en_ruta" ? (
        <TarjetaUbicacion
          ubicaciones={ubicaciones.filter((u) => u.patente === camion.patente)}
          origen={origen}
          cargado={ubicacionesCargadas}
          fallo={falloUbicacion}
          rutas={{ [camion.patente]: rutaActual.codigo }}
          alto="320px"
          vacioMensaje="Este camión no está enviando su ubicación."
        />
      ) : null}

      <Card
        titulo="Ruta actual"
        acciones={
          rutaActual ? (
            <StatusChip texto={ETIQUETA_ESTADO_RUTA[rutaActual.estado]} tono={tonoEstadoRuta(rutaActual.estado)} />
          ) : undefined
        }
      >
        {rutaActual ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-secondary">
              <Link to={`/rutas/${rutaActual.id}`} className="text-link">
                {rutaActual.codigo}
              </Link>{" "}
              · {formatearFecha(rutaActual.fecha)} · conductor: {rutaActual.conductor?.nombre ?? "sin conductor"}
            </p>
            <BarrasHorizontales
              filas={[
                {
                  clave: "paradas",
                  etiqueta: "Paradas con resultado",
                  valor: rutaActual.resueltas,
                  tope: rutaActual.paradas,
                },
                ...(operacion
                  ? [
                      {
                        clave: "entregas",
                        etiqueta: "Bultos en paradas entregadas",
                        valor: operacion.bultosEntregados,
                        tope: operacion.bultosTotales,
                      },
                    ]
                  : []),
              ]}
            />
            {operacion && operacion.observaciones.length > 0 ? (
              <ul className="list-disc pl-5 text-sm text-amber-700 dark:text-amber-300">
                {operacion.observaciones.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            ) : null}
            <Table
              columnas={columnasParadas}
              filas={detalleRuta?.paradas ?? []}
              obtenerLlave={(p) => String(p.id)}
              vacioMensaje="La ruta todavía no tiene paradas."
            />
          </div>
        ) : (
          <p className="text-sm text-text-secondary">
            {ficha.estado === "no_disponible"
              ? "El camión no está disponible, así que no tiene una ruta asignada."
              : "El camión no tiene una ruta planificada ni en curso."}
          </p>
        )}
      </Card>

      <Card
        titulo="Documentos"
        acciones={
          hayDocumentoPendiente ? (
            <Link to="/mantenimiento" className="text-sm font-medium text-link hover:underline">
              Renovar o avisar al proveedor
            </Link>
          ) : undefined
        }
      >
        <ul className="divide-y divide-border">
          {ficha.documentos.map((d) => (
            <li key={d.tipo} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="text-ink">{d.nombre}</span>
              <span className="flex items-center gap-3">
                {d.fecha && d.estado ? (
                  <>
                    <span className="text-text-secondary">
                      {formatearFecha(d.fecha)}
                      {d.estado === "vigente" ? "" : ` · ${textoVencimiento(d.fecha).toLowerCase()}`}
                    </span>
                    <StatusChip texto={ETIQUETA_ESTADO_VENCIMIENTO[d.estado]} tono={tonoEstadoVencimiento(d.estado)} />
                  </>
                ) : (
                  <span className="text-text-secondary">Sin dato</span>
                )}
                {d.archivoUrl ? (
                  <a href={urlDelServidor(d.archivoUrl)} target="_blank" rel="noreferrer" className="text-xs font-medium text-link hover:underline">
                    Ver documento
                  </a>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card titulo="Historial de disponibilidad">
        <Table
          columnas={columnasHistorial}
          filas={ficha.indisponibilidades}
          obtenerLlave={(i) => i.id}
          vacioMensaje="Este camión nunca ha sido reportado como no disponible."
        />
      </Card>

      {ficha.rutasCerradas.length > 0 ? (
        <Card titulo="Rutas anteriores">
          <ul className="divide-y divide-border text-sm">
            {ficha.rutasCerradas.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                <Link to={`/rutas/${r.id}`} className="text-link">
                  {r.codigo}
                </Link>
                <span className="text-text-secondary">
                  {formatearFecha(r.fecha)} · {r.resueltas} de {r.paradas} paradas con resultado · {r.conductor?.nombre ?? "sin conductor"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
