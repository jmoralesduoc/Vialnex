import { useEffect, useState } from "react";
import { Button, Card } from "../../components/ui";
import type { CargaVentas } from "../../lib/cargasVentas";
import { leerArchivoVenta } from "../../lib/importarVenta";
import { registrarCarga } from "../../services/cargas.service";
import { listarComunas } from "../../services/catalogos.service";
import type { ComunaZona } from "../../types";
import { ImportacionVentas } from "./ImportacionVentas";
import { InicioVentas } from "./InicioVentas";
import { VentaManual } from "./VentaManual";

export function NuevaVenta() {
  const [comunas, setComunas] = useState<ComunaZona[]>([]);
  const [cargandoDatos, setCargandoDatos] = useState(true);
  const [errorCatalogo, setErrorCatalogo] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);

  const [importando, setImportando] = useState(false);
  const [importacion, setImportacion] = useState<CargaVentas | null>(null);
  const [erroresImportacion, setErroresImportacion] = useState<string[]>([]);
  const [manual, setManual] = useState(false);

  // Las comunas se piden una vez al entrar. Sin ellas el combo no tiene qué ofrecer: se deja reintentar.
  useEffect(() => {
    let vigente = true;
    setCargandoDatos(true);
    setErrorCatalogo(null);
    listarComunas()
      .then((lista) => {
        if (vigente) setComunas(lista);
      })
      .catch((e: unknown) => {
        if (vigente) setErrorCatalogo(e instanceof Error ? e.message : "No se pudo consultar el servidor.");
      })
      .finally(() => {
        if (vigente) setCargandoDatos(false);
      });
    return () => {
      vigente = false;
    };
  }, [intento]);

  /** El archivo se lee, queda en el historial de cargas y se abre su listado para revisarlo y enviarlo. */
  async function importarArchivo(archivo: File, avisoExtra?: string) {
    setImportando(true);
    setErroresImportacion([]);
    try {
      const resultado = await leerArchivoVenta(archivo, comunas);
      if (resultado.ventas.length === 0) {
        setErroresImportacion(resultado.errores.length > 0 ? resultado.errores : ["El archivo no tiene ventas."]);
        return;
      }
      setImportacion(
        await registrarCarga(archivo.name, {
          ...resultado,
          avisos: [...(avisoExtra ? [avisoExtra] : []), ...resultado.avisos],
        }),
      );
    } catch {
      setErroresImportacion(["No se pudo leer el archivo. Verifica que sea un .xlsx o .csv válido."]);
    } finally {
      setImportando(false);
    }
  }

  if (cargandoDatos) {
    return <p className="text-sm text-text-secondary">Cargando...</p>;
  }

  if (errorCatalogo) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-xl font-semibold text-ink">Nueva venta</h1>
        <Card>
          <p className="font-semibold text-ink">No se pudo cargar el catálogo de comunas</p>
          <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errorCatalogo}</p>
          <div className="mt-3">
            <Button variante="secundario" onClick={() => setIntento((n) => n + 1)}>
              Reintentar
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-ink">Nueva venta</h1>

      {importacion ? (
        <ImportacionVentas
          key={importacion.id}
          carga={importacion}
          comunas={comunas}
          onVolver={() => setImportacion(null)}
        />
      ) : manual ? (
        <VentaManual comunas={comunas} onCancelar={() => setManual(false)} />
      ) : (
        <InicioVentas
          onArchivo={(archivo, aviso) => void importarArchivo(archivo, aviso)}
          importando={importando}
          errores={erroresImportacion}
          onManual={() => setManual(true)}
          onAbrirCarga={setImportacion}
        />
      )}
    </div>
  );
}
