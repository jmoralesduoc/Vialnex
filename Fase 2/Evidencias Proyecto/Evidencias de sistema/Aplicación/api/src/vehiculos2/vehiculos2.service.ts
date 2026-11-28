import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { CODIGOS, conCodigo } from '../comun/codigos-error';

/** El unico estado con el que un vehiculo puede recibir carga. */
export const ESTADO_DISPONIBLE = 'operativo';

/**
 * Vehiculos, solo de lectura.
 *
 * Existe para una cosa concreta: llenar el selector de patente que el
 * bodeguero usa al cerrar la carga. Crear y editar vehiculos es trabajo
 * de la administracion, no de la app movil, y por eso aca no hay POST
 * ni PUT —no es un olvido.
 */
@Injectable()
export class Vehiculos2Service {
  constructor(private readonly bd: BaseDatosService) {}

  /**
   * GET /api/v2/vehiculos
   *
   * Por omision devuelve solo los operativos, que es lo que el selector
   * necesita: ofrecer un camion en mantenimiento es ofrecer un error.
   * `?estado=todos` trae la lista completa para la administracion.
   */
  async listar(consulta: Record<string, any>) {
    const estado = String(consulta.estado ?? ESTADO_DISPONIBLE).trim();

    // 'todos' no es un estado de la base: es la forma de pedir que no se
    // filtre. Se traduce aca para que la consulta siga teniendo un solo
    // camino y el valor siga viajando como parametro.
    const donde = estado === 'todos' ? '' : 'WHERE v.estado = $1';
    const valores = estado === 'todos' ? [] : [estado];

    const filas = await this.bd.consultar<{
      id: string;
      patente: string;
      marca: string | null;
      modelo: string | null;
      estado: string;
      capacidad_kg: string | null;
      capacidad_m3: string | null;
    }>(
      `SELECT v.id, v.patente, v.marca, v.modelo, v.estado,
              v.capacidad_kg, v.capacidad_m3
         FROM vehiculos v
         ${donde}
        ORDER BY v.patente`,
      valores,
    );

    return {
      total: filas.length,
      datos: filas.map((v) => ({
        id: Number(v.id),
        patente: v.patente,
        marca: v.marca,
        modelo: v.modelo,
        estado: v.estado,
        // La descripcion lista para mostrar en el selector. Se arma aca
        // y no en la app: si manana se decide mostrar la capacidad, se
        // cambia en un lugar y no en dos clientes.
        etiqueta: [v.patente, v.marca, v.modelo].filter(Boolean).join(' · '),
        capacidadKg: v.capacidad_kg === null ? null : Number(v.capacidad_kg),
        capacidadM3: v.capacidad_m3 === null ? null : Number(v.capacidad_m3),
      })),
    };
  }

  /**
   * Comprueba que un vehiculo exista y pueda recibir carga.
   *
   * Vive aca, y no en bodega.service, porque usa el MISMO criterio que
   * el listado de arriba. Si el selector ofrece los operativos y el
   * cierre aceptara cualquiera, la app mostraria una lista que no
   * coincide con lo que el servidor admite —y al reves, un camion
   * ofrecido que despues se rechaza.
   *
   * Devuelve la patente porque quien llama la necesita para el mensaje
   * y para la bitacora; volver a consultarla seria una consulta de mas.
   */
  async exigirDisponible(idVehiculo: any) {
    const id = String(idVehiculo ?? '').trim();

    // El id entra como texto y se compara como texto: un '4abc' que
    // llegue por el cuerpo no puede reventar la consulta, y el 404
    // posterior es la respuesta correcta para un id que no existe.
    const v = await this.bd.consultarUna<{
      id: string;
      patente: string;
      estado: string;
    }>(
      'SELECT id, patente, estado FROM vehiculos WHERE id::text = $1',
      [id],
    );

    if (!v) {
      throw new NotFoundException(
        conCodigo(
          404, 'Not Found',
          'Ese vehículo no existe. Actualice la lista de patentes.',
          CODIGOS.VEHICULO_NO_EXISTE,
        ),
      );
    }

    // Separado del anterior a proposito. Los dos casos se resuelven
    // distinto: "no existe" es una lista vieja en el telefono y se
    // arregla recargandola; "en mantenimiento" es un dato real del
    // sistema, y el bodeguero tiene que elegir otro camion o avisar
    // que la marca esta mal puesta.
    if (v.estado !== ESTADO_DISPONIBLE) {
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          `El vehículo ${v.patente} está en ${v.estado} y no puede ` +
            'recibir carga. Elija otro.',
          CODIGOS.VEHICULO_NO_OPERATIVO,
        ),
      );
    }

    return { id: v.id, patente: v.patente };
  }

  /**
   * La capacidad de un vehículo, en la forma que usa el cálculo de
   * carga. Vive acá y no en bodega.service porque las columnas de
   * vehiculos son de este módulo: si mañana se agrega la altura de la
   * puerta, se toca un archivo.
   *
   * Cualquiera de los cinco datos puede venir sin cargar, y eso es
   * legítimo: un vehículo sin dimensiones no bloquea la operación, la
   * comprobación que dependa de ese dato simplemente no corre.
   */
  async capacidadDe(idVehiculo: any) {
    const v = await this.bd.consultarUna<{
      capacidad_kg: string | null; capacidad_m3: string | null;
      largo_util_cm: string | null; ancho_util_cm: string | null;
      alto_util_cm: string | null;
    }>(
      `SELECT capacidad_kg, capacidad_m3,
              largo_util_cm, ancho_util_cm, alto_util_cm
         FROM vehiculos WHERE id::text = $1`,
      [String(idVehiculo)],
    );
    const n = (x: any) => (x === null || x === undefined ? null : Number(x));
    return {
      capacidadKg: n(v?.capacidad_kg),
      capacidadM3: n(v?.capacidad_m3),
      largoCm: n(v?.largo_util_cm),
      anchoCm: n(v?.ancho_util_cm),
      altoCm: n(v?.alto_util_cm),
    };
  }
}
