import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import { useAuth } from "../../hooks/useAuth";
import { estaEnBodega } from "../../lib/bodega";
import { formatearFecha } from "../../lib/formato";
import { mensajeDeError } from "../../lib/erroresApi";
import { listarOrdenes } from "../../services/ordenes.service";
import { listarConductores, listarPersonasBodega } from "../../services/personal.service";
import type { OrdenTransporte, Persona } from "../../types";

/**
 * Consulta de conductores y bodegueros (`GET /v2/personal`). Son usuarios del sistema: el alta, la edición y el
 * activar o desactivar se hacen en Registro de usuarios, no aquí.
 */
export function Personal() {
  const { sesion } = useAuth();
  const puedeEditar = sesion?.usuario.modulos.includes("usuarios") ?? false;
  const [conductores, setConductores] = useState<Persona[]>([]);
  const [bodegueros, setBodegueros] = useState<Persona[]>([]);
  const [ordenes, setOrdenes] = useState<OrdenTransporte[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      listarConductores(true),
      listarPersonasBodega(true),
      // Solo para contar las órdenes de cada bodeguero: si falla, el personal se muestra igual.
      listarOrdenes({ estado: "en_bodega" }).catch(() => []),
    ])
      .then(([listaConductores, listaBodegueros, enBodega]) => {
        setConductores(listaConductores);
        setBodegueros(listaBodegueros);
        setOrdenes(enBodega);
      })
      .catch((e: unknown) => setError(mensajeDeError(e, {}, "No se pudo cargar el personal.")))
      .finally(() => setCargando(false));
  }, []);


  const ordenesPorBodeguero = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const orden of ordenes) {
      const id = orden.asignadaA?.id;
      if (id && estaEnBodega(orden)) conteo.set(id, (conteo.get(id) ?? 0) + 1);
    }
    return conteo;
  }, [ordenes]);

  const tarjetas = [
    { etiqueta: "Conductores activos", valor: conductores.filter((c) => c.activo).length },
    { etiqueta: "Conductores con ruta abierta", valor: conductores.filter((c) => c.rutaAbierta).length },
    { etiqueta: "Bodegueros activos", valor: bodegueros.filter((b) => b.activo).length },
    // Fichas activas cuya cuenta no deja entrar: hoy se descubre cuando la persona llama.
    {
      etiqueta: "No pueden entrar a la app",
      valor: new Set([...conductores, ...bodegueros].filter((p) => p.activo && !p.puedeEntrar).map((p) => p.id)).size,
    },
    { etiqueta: "Fichas inactivas", valor: new Set([...conductores, ...bodegueros].filter((p) => !p.activo).map((p) => p.id)).size },
  ];

  const nombre: ColumnaTabla<Persona> = {
    encabezado: "Nombre",
    render: (p) =>
      // Registro de usuarios va por la cuenta, no por la ficha.
      puedeEditar && p.usuarioId ? (
        <Link to={`/usuarios/${p.usuarioId}`} className="font-medium text-link">
          {p.nombre}
        </Link>
      ) : (
        <span className="font-medium">{p.nombre}</span>
      ),
  };
  const contacto: ColumnaTabla<Persona> = {
    encabezado: "Contacto",
    render: (p) => (
      <div className="flex flex-col text-sm">
        <span>{p.rut ?? "—"}</span>
        <span className="text-xs text-text-secondary">{[p.telefono, p.email].filter(Boolean).join(" · ") || "—"}</span>
      </div>
    ),
  };
  // El camión habitual no va aquí: el camión que lleva es el de su ruta abierta.
  const ficha: ColumnaTabla<Persona> = {
    encabezado: "Cargo y licencia",
    render: (p) => (
      <div className="flex flex-col text-sm">
        <span>{p.cargo ?? "—"}</span>
        <span className="text-xs text-text-secondary">
          {p.licencia ? `${p.licencia}${p.licenciaVence ? ` · vence el ${formatearFecha(p.licenciaVence)}` : ""}` : "Sin licencia"}
        </span>
      </div>
    ),
  };
  const estado: ColumnaTabla<Persona> = {
    encabezado: "Estado",
    render: (p) => (
      <span className="flex flex-wrap gap-1">
        {/* `activo` es el de la ficha; si puede entrar lo dice la cuenta (`puedeEntrar`). */}
        <StatusChip texto={p.activo ? "Ficha activa" : "Ficha inactiva"} tono={p.activo ? "exito" : "neutro"} />
        {p.usuarioId === null ? (
          <StatusChip texto="Sin cuenta" tono="advertencia" />
        ) : !p.puedeEntrar ? (
          <StatusChip texto="Cuenta desactivada: no puede entrar" tono="advertencia" />
        ) : null}
        {p.usuarioId !== null && !p.accesoMovil ? <StatusChip texto="Sin app móvil" tono="advertencia" /> : null}
      </span>
    ),
  };

  const columnasConductores: ColumnaTabla<Persona>[] = [
    nombre,
    contacto,
    ficha,
    estado,
    {
      encabezado: "Ruta",
      render: (p) =>
        p.rutaAbierta ? (
          <StatusChip texto={`Ruta abierta ${p.rutaAbierta}`} tono="info" />
        ) : p.disponible ? (
          <StatusChip texto="Disponible" tono="exito" />
        ) : (
          <span className="text-text-secondary">—</span>
        ),
    },
  ];

  const columnasBodegueros: ColumnaTabla<Persona>[] = [
    nombre,
    contacto,
    ficha,
    estado,
    // `asignadaA` es la cuenta, así que se cuenta por `usuarioId`.
    { encabezado: "Órdenes en bodega", render: (p) => (p.usuarioId ? (ordenesPorBodeguero.get(p.usuarioId) ?? 0) : 0) },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Personal</h1>
        <p className="text-sm text-text-secondary">
          Conductores y bodegueros. Son usuarios del sistema: se crean, editan y desactivan en{" "}
          {puedeEditar ? (
            <Link to="/usuarios" className="text-link">
              Registro de usuarios
            </Link>
          ) : (
            "Registro de usuarios"
          )}
          .
        </p>
      </div>

      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      {cargando ? (
        <p className="text-sm text-text-secondary">Cargando...</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {tarjetas.map((t) => (
              <Card key={t.etiqueta}>
                <p className="text-sm text-text-secondary">{t.etiqueta}</p>
                <p className="mt-1 text-2xl font-semibold text-ink">{t.valor}</p>
              </Card>
            ))}
          </div>

          <Card titulo="Conductores">
            <Table
              columnas={columnasConductores}
              filas={conductores}
              obtenerLlave={(p) => p.id}
              vacioMensaje="No hay usuarios con el rol de transporte."
            />
          </Card>

          <Card titulo="Bodegueros">
            <Table
              columnas={columnasBodegueros}
              filas={bodegueros}
              obtenerLlave={(p) => p.id}
              vacioMensaje="No hay usuarios con el rol de bodega."
            />
          </Card>
        </>
      )}
    </div>
  );
}
