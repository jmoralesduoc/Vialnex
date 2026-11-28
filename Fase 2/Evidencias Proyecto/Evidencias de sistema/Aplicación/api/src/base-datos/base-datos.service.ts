import {
  Injectable,
  Inject,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow } from 'pg';

import { POOL_PG } from './base-datos.tokens';

/**
 * Único punto por donde la API habla con PostgreSQL.
 *
 * Ningún servicio crea su propia conexión: todos piden consultas a este
 * servicio. Así la configuración, el manejo de errores y los logs quedan
 * en un solo lugar.
 */
@Injectable()
export class BaseDatosService implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger('BaseDatos');

  constructor(@Inject(POOL_PG) private readonly pool: Pool) {}

  /**
   * Al arrancar, comprueba que la base responde.
   * Es preferible que la API no parta a que parta y falle en el primer
   * request sin que nadie sepa por qué.
   */
  async onModuleInit() {
    try {
      const { rows } = await this.pool.query(
        'SELECT current_database() AS base, current_user AS usuario, version() AS version',
      );
      const v = rows[0].version.split(' ').slice(0, 2).join(' ');
      this.log.log(
        `Conectado a ${rows[0].base} como ${rows[0].usuario} (${v})`,
      );
    } catch (e: any) {
      this.log.error(`No se pudo conectar a la base de datos: ${e.message}`);
      throw e;
    }
  }

  async onApplicationShutdown() {
    await this.pool.end();
    this.log.log('Conexiones cerradas');
  }

  /**
   * Ejecuta una consulta y devuelve todas las filas.
   *
   * Los valores SIEMPRE van en el arreglo de parámetros, nunca concatenados
   * dentro del texto del SQL. Esto es lo que evita la inyección SQL:
   *
   *   mal:  `SELECT * FROM usuario WHERE usuario = '${entrada}'`
   *   bien: this.consultar('SELECT * FROM usuario WHERE usuario = $1', [entrada])
   */
  async consultar<T extends QueryResultRow = any>(
    sql: string,
    parametros: any[] = [],
  ): Promise<T[]> {
    const inicio = Date.now();
    try {
      const resultado = await this.pool.query<T>(sql, parametros);
      const ms = Date.now() - inicio;
      if (ms > 500) {
        this.log.warn(`Consulta lenta (${ms} ms): ${sql.slice(0, 80)}`);
      }
      return resultado.rows;
    } catch (e: any) {
      // El SQL completo va al log del servidor, nunca a la respuesta HTTP:
      // revelar la consulta le entrega la estructura de la base a quien ataca.
      this.log.error(`Error SQL: ${e.message}\n  consulta: ${sql.trim()}`);
      throw e;
    }
  }

  /** Igual que consultar, pero devuelve la primera fila o null. */
  async consultarUna<T extends QueryResultRow = any>(
    sql: string,
    parametros: any[] = [],
  ): Promise<T | null> {
    const filas = await this.consultar<T>(sql, parametros);
    return filas.length ? filas[0] : null;
  }

  /**
   * Ejecuta varias consultas dentro de una misma transacción.
   *
   * Si cualquiera falla, se deshacen todas. Se usa cuando dos escrituras
   * tienen que ocurrir juntas o no ocurrir: cerrar una orden como parcial
   * y crear su orden de reposición, por ejemplo. Si se hicieran por
   * separado y la segunda fallara, quedarían posiciones sin despachar y
   * sin orden nueva que las recupere.
   *
   * -------------------------------------------------------------------
   * EL SEGUNDO PARÁMETRO: QUIÉN ESTÁ ESCRIBIENDO
   * -------------------------------------------------------------------
   * La base lleva un historial de los cambios de estado de cada orden
   * (tabla orden_estados, disparador vn_auditar_estado). Ese disparador
   * no puede saber qué persona está detrás: la API se conecta siempre
   * con el mismo usuario de base de datos, así que para PostgreSQL
   * todos los cambios los hace «vialnex_api».
   *
   * Por eso lee una variable de sesión, `vialnex.usuario_id`. Si no se
   * la damos, el historial se escribe igual pero con el autor en NULL:
   * queda registro de que la orden cambió de estado y ninguno de quién
   * la cambió, que es justo lo que un historial existe para responder.
   *
   * Se usa set_config(..., true) y no SET LOCAL porque SET LOCAL no
   * admite parámetros: habría que concatenar el id en el SQL, y eso es
   * exactamente la puerta que este proyecto cierra en todas partes.
   * El `true` final lo deja vivo solo hasta el COMMIT, así que el valor
   * no se le queda pegado a la conexión cuando vuelve al pool y la
   * siguiente petición no hereda la identidad de la anterior.
   */
  async enTransaccion<T>(
    trabajo: (cliente: PoolClient) => Promise<T>,
    usuarioId?: string | number,
  ): Promise<T> {
    const cliente = await this.pool.connect();
    try {
      await cliente.query('BEGIN');
      if (usuarioId !== undefined && usuarioId !== null) {
        await cliente.query(
          "SELECT set_config('vialnex.usuario_id', $1, true)",
          [String(usuarioId)],
        );
      }
      const resultado = await trabajo(cliente);
      await cliente.query('COMMIT');
      return resultado;
    } catch (e: any) {
      await cliente.query('ROLLBACK');
      this.log.error(`Transacción revertida: ${e.message}`);
      throw e;
    } finally {
      // Devolver el cliente al pool va en finally: si no se libera,
      // el pool se agota y la API deja de responder.
      cliente.release();
    }
  }

  /**
   * Traduce los errores propios de PostgreSQL a algo que el cliente
   * pueda entender. Se usa en los servicios al capturar una escritura.
   */
  traducirError(e: any): never {
    // 23514 = violación de CHECK. La más común en este proyecto es
    // ck_danada_con_foto: marcar una posición como dañada sin foto.
    // 23514 = violación de CHECK -> el dato no cumple una regla: 422
    if (e.code === '23514' && e.constraint === 'ck_danada_con_foto') {
      throw new UnprocessableEntityException(
        'Una posición marcada como dañada exige una fotografía de respaldo',
      );
    }
    if (e.code === '23514') {
      throw new UnprocessableEntityException(
        `El valor no cumple la regla ${e.constraint}`,
      );
    }
    // 23505 = UNIQUE -> el registro ya existe: 409
    if (e.code === '23505') {
      throw new ConflictException('Ya existe un registro con esos datos');
    }
    // 23503 = clave foránea -> apunta a algo que no existe: 422
    if (e.code === '23503') {
      throw new UnprocessableEntityException(
        'Uno de los datos apunta a un registro que no existe',
      );
    }
    // 23502 = NOT NULL -> falta un campo obligatorio: 422
    if (e.code === '23502') {
      throw new UnprocessableEntityException(
        `Falta el campo obligatorio ${e.column}`,
      );
    }
    throw e;
  }
}
