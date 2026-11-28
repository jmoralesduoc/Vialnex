import { DATOS_AVISOS_VACIOS, type DatosAvisos } from "../lib/avisosNegocio";
import { listarIndisponibilidades } from "./disponibilidad.service";
import { listarCamiones } from "./flota.service";
import { listarCamionesOperacion, obtenerResumenMonitoreo } from "./monitoreo.service";
import { listarOrdenes } from "./ordenes.service";
import { listarAvisos, listarProveedores } from "./proveedores.service";
import { listarVentasSinOrden } from "./ventas.service";

export interface ResultadoDatosAvisos {
  datos: DatosAvisos;
  /** Algo no se pudo consultar: los avisos que dependen de eso faltan, el resto se muestra igual. */
  fallo: boolean;
}

/** Pide solo lo que necesitan los módulos de la persona, y una falla no tumba el resto. */
export async function cargarDatosAvisos(modulos: string[]): Promise<ResultadoDatosAvisos> {
  const tiene = (...ids: string[]) => ids.some((id) => modulos.includes(id));
  const datos: DatosAvisos = { ...DATOS_AVISOS_VACIOS };
  let fallo = false;

  const pedir = async (hacer: () => Promise<void>) => {
    try {
      await hacer();
    } catch {
      fallo = true;
    }
  };

  await Promise.all([
    tiene("ventas", "ordenes")
      ? pedir(async () => {
          datos.ventas = await listarVentasSinOrden();
        })
      : null,
    tiene("ordenes", "bodega", "rutas")
      ? pedir(async () => {
          datos.ordenes = await listarOrdenes({ estado: "en_bodega,carga_confirmada,carga_parcial" });
        })
      : null,
    tiene("flota", "mantenimiento")
      ? pedir(async () => {
          [datos.camiones, datos.proveedores] = await Promise.all([listarCamiones(), listarProveedores()]);
        })
      : null,
    tiene("mantenimiento")
      ? pedir(async () => {
          [datos.indisponibilidades, datos.avisosProveedor] = await Promise.all([
            listarIndisponibilidades(),
            listarAvisos(),
          ]);
        })
      : null,
    tiene("monitoreo")
      ? pedir(async () => {
          [datos.operacion, datos.resumen] = await Promise.all([listarCamionesOperacion(), obtenerResumenMonitoreo()]);
        })
      : null,
  ]);

  return { datos, fallo };
}
