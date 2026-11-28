import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Anillo, Card, Columnas, Input } from "../../components/ui";
import { cierresPorDia } from "../../lib/dashboard";
import { mensajeDeError } from "../../lib/erroresApi";
import { formatearFecha } from "../../lib/formato";
import { listarRutas } from "../../services/rutas.service";
import { RutasCerradas } from "./RutasCerradas";
import type { Ruta } from "../../types";

function fechaLocal(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

function haceDias(dias: number): string {
  const hoy = new Date();
  return fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - dias));
}

/** AAAA-MM-DD como fecha local a medianoche. */
function aFecha(fecha: string): Date {
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

/** Días entre dos fechas AAAA-MM-DD, contando ambas. */
function diasEntre(desde: string, hasta: string): number {
  return Math.round((aFecha(hasta).getTime() - aFecha(desde).getTime()) / 86_400_000) + 1;
}

const ATAJOS = [
  { texto: "Hoy", dias: 0 },
  { texto: "7 días", dias: 6 },
  { texto: "30 días", dias: 29 },
];

interface ListaRutasCerradasProps {
  /** Dashboard al que vuelve: el general o el operativo. */
  volverA: string;
}

/** Todas las rutas cerradas entre dos fechas, con lo que registró el conductor en cada parada. */
export function ListaRutasCerradas({ volverA }: ListaRutasCerradasProps) {
  const [rutas, setRutas] = useState<Ruta[] | null>(null);
  const [error, setError] = useState("");
  const [desde, setDesde] = useState(() => haceDias(6));
  const [hasta, setHasta] = useState(() => haceDias(0));

  useEffect(() => {
    listarRutas({ estado: "cerrada" })
      .then(setRutas)
      .catch((e) => setError(mensajeDeError(e, {}, "No se pudieron cargar las rutas cerradas.")));
  }, []);

  const rangoValido = desde !== "" && hasta !== "" && desde <= hasta;
  const enRango = useMemo(
    () => (rutas && rangoValido ? rutas.filter((r) => r.fecha >= desde && r.fecha <= hasta).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id) : []),
    [rutas, desde, hasta, rangoValido],
  );
  const paradas = enRango.reduce((suma, r) => suma + r.paradas, 0);
  const resueltas = enRango.reduce((suma, r) => suma + r.resueltas, 0);
  const dias = rangoValido ? diasEntre(desde, hasta) : 0;
  const porDia = rangoValido && dias <= 62 ? cierresPorDia(enRango, dias, aFecha(hasta)) : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to={volverA} className="text-sm text-link">
          ← Volver al dashboard
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink">Rutas cerradas</h1>
        <p className="text-sm text-text-secondary">Lo que registró cada conductor: resultado, foto, firma y nota de cada parada.</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <Input label="Desde" type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
          <Input label="Hasta" type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
          <div className="flex gap-2">
            {ATAJOS.map((a) => {
              const activo = desde === haceDias(a.dias) && hasta === haceDias(0);
              return (
                <button
                  key={a.texto}
                  type="button"
                  onClick={() => {
                    setDesde(haceDias(a.dias));
                    setHasta(haceDias(0));
                  }}
                  className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                    activo ? "border-primary bg-primary text-white" : "border-border text-text-secondary hover:border-primary hover:text-ink"
                  }`}
                >
                  {a.texto}
                </button>
              );
            })}
          </div>
        </div>
        {!rangoValido ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">La fecha «desde» tiene que ser anterior o igual a «hasta».</p> : null}
      </Card>

      {error ? (
        <Card>
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </Card>
      ) : !rutas ? (
        <p className="text-sm text-text-secondary">Cargando...</p>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_1fr]">
            <Card titulo="Paradas con resultado">
              <div className="flex items-center gap-5">
                <Anillo valor={resueltas} tope={paradas} tamano={112} grosor={10} descripcion={`${resueltas} de ${paradas} paradas con resultado`} />
                <div className="text-sm">
                  <p className="font-display text-escala-32 font-semibold leading-none tabular-nums text-ink">{enRango.length}</p>
                  <p className="text-text-secondary">{enRango.length === 1 ? "ruta cerrada" : "rutas cerradas"}</p>
                  <p className="mt-2 tabular-nums text-text-secondary">
                    {resueltas} de {paradas} paradas
                  </p>
                </div>
              </div>
            </Card>
            <Card titulo="Cierres por día">
              {porDia.length === 0 ? (
                <p className="text-sm text-text-secondary">Elige un rango de hasta 62 días para ver el gráfico.</p>
              ) : (
                <Columnas
                  filas={porDia}
                  alto={120}
                  globo={(f) => `${formatearFecha(f.clave)}: ${f.valor} ${f.valor === 1 ? "ruta" : "rutas"}`}
                  etiqueta={(f, i) => (porDia.length <= 14 || i % Math.ceil(porDia.length / 10) === 0 ? f.clave.slice(8) : null)}
                />
              )}
            </Card>
          </div>

          <RutasCerradas
            rutas={enRango}
            vacioMensaje={rangoValido ? `No hay rutas cerradas entre el ${formatearFecha(desde)} y el ${formatearFecha(hasta)}.` : "Corrige el rango de fechas."}
          />
        </>
      )}
    </div>
  );
}
