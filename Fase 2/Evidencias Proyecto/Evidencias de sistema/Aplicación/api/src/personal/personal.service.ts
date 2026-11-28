import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { CODIGOS, conCodigo, errorConCodigo } from '../comun/codigos-error';

/**
 * El personal de operaciones: conductores y bodegueros.
 *
 * OJO con la identidad, que es la trampa de este modulo. Hay DOS id
 * distintos para la misma persona:
 *
 *   usuarios.id    quien entra al sistema; es el 'sub' del token
 *   personal.id    la ficha de operaciones; es a lo que apunta
 *                  rutas.conductor_id y lo que recibe crear_ruta
 *                  en su parametro p_personal
 *
 * 'personal.usuario_id' los une. Confundirlos crea rutas asignadas a
 * otra persona —o que fallan por clave foranea—, asi que este servicio
 * devuelve los dos, nombrados, y nunca uno solo.
 *
 * El RUT vive en las dos tablas, las dos con restriccion unica. Manda
 * el de 'usuarios': la ficha lo copia al crearse y no se edita aparte.
 */
@Injectable()
export class PersonalService {
  constructor(private readonly bd: BaseDatosService) {}

  /**
   * Si la base ya tiene la columna del camion habitual.
   *
   * La API y la base se despliegan por separado —la base la aplica
   * otra persona, cuando puede—, asi que esta version tiene que
   * funcionar con la peticion 24 aplicada y sin ella. Se consulta una
   * vez y se recuerda: es una propiedad del esquema, no del dato.
   */
  private tieneHabitual: boolean | null = null;

  private async conHabitual(): Promise<boolean> {
    if (this.tieneHabitual === null) {
      const f = await this.bd.consultarUna<any>(
        `SELECT 1 AS si FROM information_schema.columns
          WHERE table_schema = 'VialNex' AND table_name = 'personal'
            AND column_name = 'vehiculo_habitual_id'`,
        [],
      );
      this.tieneHabitual = !!f;
    }
    return this.tieneHabitual;
  }

  async listar(consulta: Record<string, any>) {
    const habitual = await this.conHabitual();
    const valores: any[] = [];
    const condiciones: string[] = [];

    // Por defecto solo los activos: una pantalla de asignacion que
    // ofrece gente desvinculada hace que alguien la asigne.
    if (String(consulta.todos) !== 'true') {
      condiciones.push('p.activo');
    }
    // Para encontrar la ficha de una cuenta sin traerlas todas: la web
    // estaba pidiendo ?todos=true y buscando en memoria.
    if (consulta.usuario_id) {
      valores.push(Number(consulta.usuario_id));
      condiciones.push(`p.usuario_id = $${valores.length}`);
    }
    if (consulta.rol) {
      valores.push(String(consulta.rol));
      condiciones.push(`EXISTS (
        SELECT 1 FROM usuarios_roles ur
          JOIN roles r ON r.id = ur.rol_id
         WHERE ur.usuario_id = p.usuario_id AND r.nombre = $${valores.length})`);
    }

    const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const filas = await this.bd.consultar<any>(
      `SELECT p.id, p.nombre, p.rut, p.cargo, p.licencia, p.licencia_vence,
              p.activo, p.usuario_id,
              ${habitual ? 'p.vehiculo_habitual_id' : 'NULL::bigint AS vehiculo_habitual_id'},
              ${habitual ? 'vh.patente AS habitual_patente,' : 'NULL::text AS habitual_patente,'}
              ${habitual ? 'vh.marca AS habitual_marca, vh.modelo AS habitual_modelo,' : 'NULL::text AS habitual_marca, NULL::text AS habitual_modelo,'}
              u.email, u.activo AS usuario_activo, u.movil, u.telefono,
              ARRAY(
                SELECT r.nombre FROM usuarios_roles ur
                  JOIN roles r ON r.id = ur.rol_id
                 WHERE ur.usuario_id = p.usuario_id ORDER BY r.nombre
              ) AS roles,
              -- La ruta abierta que tiene hoy, si tiene. Se deduce de
              -- las rutas y no de una columna 'ocupado': una bandera se
              -- queda pegada cuando algo falla a mitad de camino.
              (SELECT ru.codigo FROM rutas ru
                WHERE ru.conductor_id = p.id
                  AND ru.estado IN ('planificada', 'en_ruta')
                ORDER BY ru.id DESC LIMIT 1) AS ruta_abierta
         FROM personal p
         LEFT JOIN usuarios u ON u.id = p.usuario_id
         ${habitual ? 'LEFT JOIN vehiculos vh ON vh.id = p.vehiculo_habitual_id' : ''}
         ${donde}
        ORDER BY p.nombre`,
      valores,
    );

    return {
      total: filas.length,
      datos: filas.map((f) => this.armar(f)),
    };
  }

  async obtener(id: number) {
    const r = await this.listar({ todos: 'true' });
    const f = r.datos.find((p: any) => p.id === id);
    if (!f) {
      throw new NotFoundException(
        conCodigo(404, 'Not Found', 'Esa ficha no existe.',
          CODIGOS.SIN_PERSONAL),
      );
    }
    return f;
  }

  /**
   * POST /api/v2/personal
   *
   * La ficha de una persona que ya tiene cuenta. No crea usuarios: eso
   * es Registro de usuarios, y duplicar el alta terminaria con dos
   * personas para el mismo humano.
   */
  async crear(cuerpo: any, usuarioId: string) {
    return this.bd.enTransaccion(async (cliente) => {
      const u = await cliente.query(
        'SELECT id, nombre, rut FROM usuarios WHERE id = $1',
        [cuerpo.usuario_id],
      );
      if (!u.rowCount) {
        throw errorConCodigo(404, 'Not Found',
          'Esa cuenta no existe.', CODIGOS.USUARIO_NO_EXISTE);
      }

      const ya = await cliente.query(
        'SELECT id FROM personal WHERE usuario_id = $1',
        [cuerpo.usuario_id],
      );
      if (ya.rowCount) {
        throw errorConCodigo(409, 'Conflict',
          'Esa cuenta ya tiene ficha de personal.',
          CODIGOS.PERSONAL_YA_EXISTE);
      }

      const habitual = await this.conHabitual();
      if (cuerpo.vehiculo_habitual_id != null && !habitual) {
        // Antes se ignoraba en silencio. Aceptar un campo y no
        // guardarlo es peor que rechazarlo: el que llama se queda
        // creyendo que quedo.
        throw errorConCodigo(422, 'Unprocessable Entity',
          'El camión habitual todavía no está disponible: falta ' +
          'aplicar la petición 24 en la base.',
          CODIGOS.DATOS_INVALIDOS);
      }
      // El nombre y el RUT salen de la cuenta: son el mismo dato y
      // tener dos copias editables termina con las dos distintas.
      const r = await cliente.query(
        `INSERT INTO personal
           (usuario_id, nombre, rut, cargo, licencia, licencia_vence, activo
            ${habitual ? ', vehiculo_habitual_id' : ''})
         VALUES ($1, $2, $3, $4, $5, $6, true
            ${habitual ? ', $7::bigint' : ''})
         RETURNING id`,
        [
          cuerpo.usuario_id,
          u.rows[0].nombre,
          u.rows[0].rut,
          cuerpo.cargo,
          cuerpo.licencia ?? null,
          cuerpo.licencia_vence ?? null,
          ...(habitual ? [cuerpo.vehiculo_habitual_id ?? null] : []),
        ],
      );
      return Number(r.rows[0].id);
    }, usuarioId).then((id) => this.obtener(id));
  }

  /**
   * PUT /api/v2/personal/:id
   *
   * Cambia lo que es propio de la ficha. El nombre y el RUT no: esos
   * se cambian en la cuenta y la ficha los sigue.
   */
  async modificar(id: number, cuerpo: any, usuarioId: string) {
    const habitual = await this.conHabitual();

    if (cuerpo.vehiculo_habitual_id != null && !habitual) {
      throw errorConCodigo(422, 'Unprocessable Entity',
        'El camión habitual todavía no está disponible: falta aplicar ' +
        'la petición 24 en la base.',
        CODIGOS.DATOS_INVALIDOS);
    }

    await this.bd.enTransaccion(async (cliente) => {
      const r = await cliente.query(
        `UPDATE personal
            SET cargo          = coalesce($2::text, cargo),
                licencia       = $3::text,
                licencia_vence = $4::date,
                activo         = coalesce($5::boolean, activo)
                ${habitual ? ', vehiculo_habitual_id = $6::bigint' : ''}
          WHERE id = $1`,
        [
          id,
          cuerpo.cargo ?? null,
          cuerpo.licencia ?? null,
          cuerpo.licencia_vence ?? null,
          cuerpo.activo ?? null,
          ...(habitual ? [cuerpo.vehiculo_habitual_id ?? null] : []),
        ],
      );
      if (!r.rowCount) {
        throw errorConCodigo(404, 'Not Found', 'Esa ficha no existe.',
          CODIGOS.SIN_PERSONAL);
      }
    }, usuarioId);

    return this.obtener(id);
  }

  private armar(f: any) {
    return {
      /** El id de la FICHA: es el que va en crear_ruta y en rutas. */
      id: Number(f.id),
      /** El id de la CUENTA, o null si la ficha no tiene usuario. */
      usuarioId: f.usuario_id === null ? null : Number(f.usuario_id),
      nombre: f.nombre,
      rut: f.rut,
      cargo: f.cargo,
      licencia: f.licencia,
      licenciaVence: f.licencia_vence,
      email: f.email,
      telefono: f.telefono,
      activo: f.activo,
      /**
       * Una ficha activa cuya cuenta esta desactivada no puede
       * trabajar: no va a poder entrar a la aplicacion.
       */
      puedeEntrar: f.usuario_id !== null && f.usuario_activo === true,
      accesoMovil: f.movil === true,
      roles: f.roles ?? [],
      /**
       * El camion que suele llevar. Es una propuesta para la pantalla
       * de crear ruta; el que vale es el de la ruta.
       */
      vehiculoHabitual:
        f.vehiculo_habitual_id === null || f.vehiculo_habitual_id === undefined
          ? null
          : {
              id: Number(f.vehiculo_habitual_id),
              patente: f.habitual_patente,
              etiqueta: [f.habitual_patente, f.habitual_marca, f.habitual_modelo]
                .filter(Boolean)
                .join(' · '),
            },
      rutaAbierta: f.ruta_abierta,
      disponible: f.activo && !f.ruta_abierta && f.usuario_activo === true,
    };
  }
}
