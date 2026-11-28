import { useEffect, useRef, useState, type DragEvent } from "react";
import { Button, Card, Icono, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import type { TonoChip } from "../../components/ui/StatusChip";
import {
  ETIQUETA_ESTADO_CARGA,
  accionCarga,
  estadoCarga,
  productosDeCarga,
  tipoArchivo,
  ventasConProblemas,
  type CargaVentas,
  type EstadoCarga,
} from "../../lib/cargasVentas";
import { formatearFechaHora } from "../../lib/formato";
import { PLANTILLA_CSV, EXTENSIONES_ACEPTADAS } from "../../lib/importarVenta";
import { listarCargas } from "../../services/cargas.service";

const TONO_ESTADO: Record<EstadoCarga, TonoChip> = {
  procesada: "exito",
  con_errores: "peligro",
  pendiente: "advertencia",
};

const COLUMNAS_OBLIGATORIAS = ["producto", "bultos", "largo_cm", "ancho_cm", "alto_cm", "peso_kg"];
const COLUMNAS_PARA_PROCESAR = ["folio", "cliente", "direccion", "comuna", "fecha_despacho"];

const CARGAS_VISIBLES = 3;

function descargarPlantilla() {
  const url = URL.createObjectURL(new Blob(["﻿" + PLANTILLA_CSV], { type: "text/csv;charset=utf-8" }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = "plantilla-venta.csv";
  enlace.click();
  URL.revokeObjectURL(url);
}

interface InicioVentasProps {
  /** `aviso` va al listado del archivo, que es lo que se ve después de cargarlo. */
  onArchivo: (archivo: File, aviso?: string) => void;
  importando: boolean;
  errores: string[];
  onManual: () => void;
  onAbrirCarga: (carga: CargaVentas) => void;
}

/** Lo primero que se ve en Nueva venta: las ventas entran por archivo; el formulario manual es la excepción. */
export function InicioVentas({ onArchivo, importando, errores, onManual, onAbrirCarga }: InicioVentasProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [cargas, setCargas] = useState<CargaVentas[]>([]);
  const [verTodas, setVerTodas] = useState(false);

  useEffect(() => {
    listarCargas().then(setCargas);
  }, []);

  function alSoltar(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault();
    setArrastrando(false);
    const archivos = evento.dataTransfer.files;
    if (archivos.length === 0 || importando) return;
    onArchivo(archivos[0]!, archivos.length > 1 ? `Soltaste ${archivos.length} archivos: se cargó solo el primero.` : undefined);
  }

  const visibles = verTodas ? cargas : cargas.slice(0, CARGAS_VISIBLES);

  const columnas: ColumnaTabla<CargaVentas>[] = [
    {
      encabezado: "Archivo",
      render: (c) => {
        const tipo = tipoArchivo(c.nombreArchivo);
        return (
          <span className="flex items-center gap-2">
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                tipo === "csv" ? "bg-primary/10 text-link" : "bg-accent/10 text-accent"
              }`}
            >
              {tipo.toUpperCase()}
            </span>
            <span className="text-ink">{c.nombreArchivo}</span>
          </span>
        );
      },
    },
    { encabezado: "Fecha de carga", className: "whitespace-nowrap", render: (c) => formatearFechaHora(c.fecha) },
    { encabezado: "Ventas", render: (c) => c.filas.length },
    { encabezado: "Productos", render: (c) => productosDeCarga(c.filas) },
    {
      encabezado: "Estado",
      render: (c) => {
        const estado = estadoCarga(c.filas);
        const problemas = ventasConProblemas(c.filas);
        return (
          <span className="flex flex-wrap items-center gap-2">
            <StatusChip texto={ETIQUETA_ESTADO_CARGA[estado]} tono={TONO_ESTADO[estado]} />
            {estado === "con_errores" ? (
              <span className="text-xs text-text-secondary">
                {problemas} {problemas === 1 ? "venta" : "ventas"}
              </span>
            ) : null}
          </span>
        );
      },
    },
    {
      encabezado: "Acciones",
      className: "whitespace-nowrap text-right",
      render: (c) => (
        <button
          type="button"
          onClick={() => onAbrirCarga(c)}
          className="text-sm font-semibold text-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {accionCarga(estadoCarga(c.filas))}
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {errores.length > 0 ? (
        <Card>
          <p className="text-sm font-medium text-ink">No se pudo cargar el archivo:</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-red-600 dark:text-red-400">
            {errores.map((mensaje) => (
              <li key={mensaje}>{mensaje}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div
          role="group"
          aria-label="Zona para soltar el archivo"
          onDragOver={(e) => {
            e.preventDefault();
            setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={alSoltar}
          className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors lg:row-span-2 ${
            arrastrando ? "border-primary bg-primary/10" : "border-primary/40 bg-surface"
          }`}
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-link">
            <Icono nombre="subir" tamano={26} />
          </span>
          <div>
            <p className="text-lg font-semibold text-ink">Arrastra tu Excel o CSV aquí</p>
            <p className="text-sm text-text-secondary">o selecciónalo desde tu equipo</p>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept={EXTENSIONES_ACEPTADAS}
            className="hidden"
            data-testid="input-archivo-productos"
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              if (archivo) onArchivo(archivo);
              e.target.value = "";
            }}
          />
          <Button onClick={() => inputRef.current?.click()} disabled={importando}>
            {importando ? "Leyendo archivo..." : "Seleccionar archivo"}
          </Button>

          <p className="max-w-md text-xs text-text-secondary">
            Archivos .xlsx o .csv. Cada fila es un producto; las filas con el mismo folio forman una venta.
          </p>
          <button
            type="button"
            onClick={descargarPlantilla}
            className="text-sm font-semibold text-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Descargar plantilla
          </button>
        </div>

        <Card titulo="Columnas del archivo">
          <p className="-mt-2 text-xs text-text-secondary">Las marcadas con * son obligatorias</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {COLUMNAS_OBLIGATORIAS.map((columna) => (
              <span
                key={columna}
                className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-link"
              >
                {columna} *
              </span>
            ))}
            {COLUMNAS_PARA_PROCESAR.map((columna) => (
              <span
                key={columna}
                className="rounded-full border border-border bg-bg px-3 py-1 text-xs text-text-secondary"
              >
                {columna}
              </span>
            ))}
          </div>
          <p className="mt-3 text-xs text-text-secondary">Las grises se necesitan para registrar la venta.</p>
          <p className="mt-2 text-xs text-text-secondary">
            También acepta rut_cliente. Una columna zona se ignora: la zona sale de la comuna. El precio lo calcula
            la tarifa al registrar cada venta.
          </p>
        </Card>

        <Card>
          <p className="font-semibold text-ink">¿Solo una venta?</p>
          <p className="mt-1 text-sm text-text-secondary">Regístrala a mano, sin preparar un archivo.</p>
          <div className="mt-3">
            <Button variante="secundario" onClick={onManual}>
              Crear venta manual
            </Button>
          </div>
        </Card>
      </div>

      <Card
        titulo="Últimas cargas"
        acciones={
          cargas.length > CARGAS_VISIBLES ? (
            <button
              type="button"
              onClick={() => setVerTodas((valor) => !valor)}
              className="text-sm font-semibold text-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {verTodas ? "Ver menos" : "Ver todas"}
            </button>
          ) : undefined
        }
      >
        <Table
          columnas={columnas}
          filas={visibles}
          obtenerLlave={(c) => c.id}
          vacioMensaje="Todavía no has cargado archivos. Cuando cargues uno aparecerá aquí."
        />
      </Card>
    </div>
  );
}
