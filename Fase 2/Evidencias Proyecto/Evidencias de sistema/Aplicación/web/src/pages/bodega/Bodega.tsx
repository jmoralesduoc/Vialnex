import { useCallback, useEffect, useState } from "react";
import { Button, Card, Select, StatusChip } from "../../components/ui";
import { mensajeDeError } from "../../lib/erroresApi";
import { listarBodegueros } from "../../services/bodegueros.service";
import { listarOrdenes } from "../../services/ordenes.service";
import type { Bodeguero, OrdenTransporte } from "../../types";
import { CargaOrden } from "./CargaOrden";

/**
 * Órdenes en bodega, leídas de la API. Lo que se escanea aquí lo ve la app móvil y al revés.
 * El filtro va a la API (`asignada_a`): 'yo' lo resuelve con el token.
 */
export function Bodega() {
  const [ordenes, setOrdenes] = useState<OrdenTransporte[]>([]);
  const [bodegueros, setBodegueros] = useState<Bodeguero[]>([]);
  const [filtro, setFiltro] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [abiertaId, setAbiertaId] = useState<number | null>(null);

  const cargarDatos = useCallback(async () => {
    try {
      setOrdenes(await listarOrdenes({ estado: "en_bodega", asignada_a: filtro || undefined }));
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e, {}, "No se pudieron cargar las órdenes."));
    } finally {
      setCargando(false);
    }
  }, [filtro]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  useEffect(() => {
    // Solo rotula el filtro: si quien entra no puede ver usuarios, la página igual funciona.
    listarBodegueros().then(setBodegueros, () => {});
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Bodega y carga</h1>
        <p className="text-sm text-text-secondary">
          Elige el camión, escanea los códigos de cada orden y confirma la carga.
        </p>
      </div>

      {abiertaId !== null ? (
        <CargaOrden key={abiertaId} ordenId={abiertaId} onCerrar={() => setAbiertaId(null)} onCambio={cargarDatos} />
      ) : null}

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">Órdenes en bodega</h2>
          <Select
            label="Asignadas a"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            opciones={[
              { valor: "", etiqueta: "Todas" },
              { valor: "yo", etiqueta: "A mí" },
              ...bodegueros.map((b) => ({ valor: b.id, etiqueta: b.activo ? b.nombre : `${b.nombre} (inactivo)` })),
              { valor: "nadie", etiqueta: "Sin asignar" },
            ]}
          />
        </div>

        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

        {cargando ? (
          <p className="text-sm text-text-secondary">Cargando...</p>
        ) : ordenes.length === 0 ? (
          <Card>
            <p className="text-sm text-text-secondary">No hay órdenes en bodega con este filtro.</p>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ordenes.map((orden) => {
              const { cargadas, posiciones, pendientes } = orden.avance;
              return (
                <Card
                  key={orden.id}
                  titulo={orden.codigo}
                  acciones={
                    <StatusChip
                      texto={`${cargadas} / ${posiciones}`}
                      tono={pendientes === 0 && posiciones > 0 ? "exito" : "advertencia"}
                    />
                  }
                >
                  <p className="text-sm text-text-secondary">
                    {orden.asignadaA ? `Asignada a ${orden.asignadaA.nombre}` : "Sin asignar"} ·{" "}
                    {orden.vehiculoCarga ? `camión ${orden.vehiculoCarga.patente}` : "sin camión"}
                  </p>
                  <div className="mt-3">
                    <Button variante={abiertaId === orden.id ? "secundario" : "primario"} onClick={() => setAbiertaId(orden.id)}>
                      {pendientes === 0 && posiciones > 0 ? "Confirmar carga" : "Cargar"}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
