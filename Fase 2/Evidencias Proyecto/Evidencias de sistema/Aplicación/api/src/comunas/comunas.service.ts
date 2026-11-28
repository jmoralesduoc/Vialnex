import { Injectable } from '@nestjs/common';

import { BaseDatosService } from '../base-datos/base-datos.service';

/**
 * Catalogo de comunas, solo de lectura.
 *
 * ---------------------------------------------------------------------
 * POR QUE EXISTE
 * ---------------------------------------------------------------------
 * La aplicacion web validaba la comuna de destino contra una lista
 * escrita dentro de su propio codigo. El sintoma: con la tabla
 * 'comunas' vacia la pantalla daba por buenas Maipu y Pudahuel, y con
 * la tabla cargada seguia rechazando San Miguel, Estacion Central, La
 * Reina, Cerrillos, Peñalolen e Independencia. Dos catalogos, y el que
 * mandaba era el equivocado.
 *
 * Con este endpoint hay una sola fuente. El dia que se agregue una
 * comuna a la base, la carga de ventas la acepta sin recompilar la web.
 *
 * ---------------------------------------------------------------------
 * LA ZONA VIAJA CON LA COMUNA, Y NO AL REVES
 * ---------------------------------------------------------------------
 * La zona tarifaria la determina la comuna de destino, no quien digita
 * la venta. Por eso se devuelve junto a cada comuna: asi el cliente
 * puede mostrarla, pero no elegirla. Si el archivo de carga trae una
 * zona distinta, manda esta.
 */
@Injectable()
export class ComunasService {
  constructor(private readonly bd: BaseDatosService) {}

  /**
   * GET /api/v2/comunas
   *
   * Por omision devuelve solo las activas, que es lo que el selector y
   * la validacion necesitan: ofrecer una comuna dada de baja es ofrecer
   * un error. `?activa=todas` trae el catalogo completo.
   */
  async listar(consulta: Record<string, any>) {
    const activa = String(consulta.activa ?? '').trim().toLowerCase();
    const condiciones: string[] = [];
    const valores: any[] = [];

    if (activa !== 'todas') condiciones.push('c.activa');

    // El filtro por region sirve para el dia en que el catalogo pase de
    // la Region Metropolitana al resto del pais: la pantalla pide solo
    // la region donde opera y no arrastra 300 comunas que no usa.
    if (consulta.region) {
      valores.push(String(consulta.region).trim());
      condiciones.push(`c.region_normalizada =
        lower(translate(btrim($${valores.length}),
              'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'))`);
    }

    const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

    const filas = await this.bd.consultar<{
      id: string;
      nombre: string;
      region: string;
      nombre_normalizado: string;
      zona_id: string;
      zona: string;
    }>(
      `SELECT c.id, c.nombre, c.region, c.nombre_normalizado,
              z.id AS zona_id, z.nombre AS zona
         FROM comunas c
         JOIN zonas z ON z.id = c.zona_id
         ${donde}
        ORDER BY c.region, c.nombre`,
      valores,
    );

    return {
      total: filas.length,
      datos: filas.map((c) => ({
        id: Number(c.id),
        nombre: c.nombre,
        region: c.region,
        // La forma sin tildes ni mayusculas, que es con la que compara
        // la base. Se entrega para que el cliente pueda cotejar lo que
        // viene en un archivo de carga sin reimplementar esa regla y
        // arriesgarse a que las dos normalizaciones se separen.
        clave: c.nombre_normalizado,
        zona: { id: Number(c.zona_id), nombre: c.zona },
      })),
    };
  }
}
