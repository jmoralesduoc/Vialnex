import { Injectable, NotFoundException } from '@nestjs/common';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { CODIGOS, conCodigo, errorConCodigo } from '../comun/codigos-error';

/**
 * El lado web de las rutas: planificar.
 *
 * El lado movil —ver la ruta propia, iniciarla, registrar entregas—
 * esta en RutasService. Se separan porque son dos usuarios distintos
 * con dos permisos distintos: aca planifica el despachador y alla
 * trabaja el conductor.
 *
 * Toda la logica es de las funciones de la base. Este servicio resuelve
 * lo que ellas no reciben —el codigo de la ruta, el orden de las
 * paradas— y traduce sus errores a codigos estables.
 */
@Injectable()
export class PlanificacionService {
  constructor(private readonly bd: BaseDatosService) {}

  /** GET /api/v2/rutas */
  async listar(consulta: Record<string, any>) {
    const valores: any[] = [];
    const condiciones: string[] = [];

    if (consulta.estado) {
      valores.push(String(consulta.estado));
      condiciones.push(`r.estado = $${valores.length}`);
    }
    if (String(consulta.abiertas) === 'true') {
      condiciones.push("r.estado IN ('planificada', 'en_ruta')");
    }
    if (consulta.fecha) {
      valores.push(String(consulta.fecha));
      condiciones.push(`r.fecha = $${valores.length}::date`);
    }

    const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const filas = await this.bd.consultar<any>(
      `SELECT r.id, r.codigo, r.estado, r.fecha,
              v.id AS vehiculo_id, v.patente,
              pe.id AS conductor_id, pe.nombre AS conductor,
              (SELECT count(*) FROM paradas_ruta pr
                WHERE pr.ruta_id = r.id) AS paradas,
              (SELECT count(*) FROM paradas_ruta pr
                WHERE pr.ruta_id = r.id
                  AND EXISTS (SELECT 1 FROM entregas e
                               WHERE e.parada_id = pr.id)) AS resueltas
         FROM rutas r
         JOIN vehiculos v ON v.id = r.vehiculo_id
         LEFT JOIN personal pe ON pe.id = r.conductor_id
         ${donde}
        ORDER BY r.fecha DESC, r.id DESC
        LIMIT 200`,
      valores,
    );

    return {
      total: filas.length,
      datos: filas.map((f) => ({
        id: Number(f.id),
        codigo: f.codigo,
        estado: f.estado,
        fecha: f.fecha,
        vehiculo: { id: Number(f.vehiculo_id), patente: f.patente },
        conductor: f.conductor_id
          ? { id: Number(f.conductor_id), nombre: f.conductor }
          : null,
        paradas: Number(f.paradas),
        resueltas: Number(f.resueltas),
      })),
    };
  }

  /**
   * GET /api/v2/rutas/ubicaciones
   *
   * La ultima posicion de cada ruta abierta (no cerrada), para el mapa
   * de despacho. DISTINCT ON se queda con la fila mas reciente por ruta
   * segun capturada_en. Una ruta abierta sin puntos igual aparece, con
   * lat, lng y registradaEn en null.
   *
   * numeric llega de pg como texto: lat y lng se convierten a numero.
   * La velocidad no se registra todavia, por eso va en null.
   */
  async ubicaciones() {
    const filas = await this.bd.consultar<any>(
      `SELECT r.id AS ruta_id, u.latitud, u.longitud, u.capturada_en,
              v.patente
         FROM "VialNex".rutas r
         JOIN "VialNex".vehiculos v ON v.id = r.vehiculo_id
         LEFT JOIN (SELECT DISTINCT ON (ruta_id)
                           ruta_id, latitud, longitud, capturada_en
                      FROM "VialNex".ubicaciones_ruta
                     ORDER BY ruta_id, capturada_en DESC) u
                ON u.ruta_id = r.id
        WHERE r.estado <> 'cerrada'
        ORDER BY r.id`,
    );

    // Number(null) daria 0, que en un mapa es un punto real: sin
    // ubicacion se manda null.
    const num = (x: any) => (x === null || x === undefined ? null : Number(x));

    return filas.map((f) => ({
      patente: f.patente,
      rutaId: Number(f.ruta_id),
      lat: num(f.latitud),
      lng: num(f.longitud),
      velocidadKmh: null,
      registradaEn: f.capturada_en
        ? new Date(f.capturada_en).toISOString()
        : null,
    }));
  }

  /** GET /api/v2/rutas/:id */
  async obtener(id: number) {
    if (!Number.isFinite(id)) {
      throw new NotFoundException(
        conCodigo(404, 'Not Found', 'Esa ruta no existe.', CODIGOS.SIN_RUTA),
      );
    }
    const r = await this.bd.consultarUna<any>(
      `SELECT r.id, r.codigo, r.estado, r.fecha, r.salida_en, r.cierre_en,
              v.id AS vehiculo_id, v.patente,
              pe.id AS conductor_id, pe.nombre AS conductor
         FROM rutas r
         JOIN vehiculos v ON v.id = r.vehiculo_id
         LEFT JOIN personal pe ON pe.id = r.conductor_id
        WHERE r.id = $1`,
      [id],
    );
    if (!r) {
      throw new NotFoundException(
        conCodigo(404, 'Not Found', 'Esa ruta no existe.', CODIGOS.SIN_RUTA),
      );
    }

    const paradas = await this.bd.consultar<any>(
      `SELECT pr.id, pr.secuencia,
              EXISTS (SELECT 1 FROM entregas e
                       WHERE e.parada_id = pr.id) AS resuelta,
              EXISTS (SELECT 1 FROM entregas e
                       WHERE e.parada_id = pr.id
                         AND e.resultado = 'entregada') AS entregada,
              g.numero AS guia, o.id AS orden_id, o.codigo AS orden,
              ve.destinatario, ve.direccion_destino,
              coalesce(co.nombre, ve.comuna_destino) AS comuna,
              ve.ventana_desde, ve.ventana_hasta, ve.telefono_destino,
              en.resultado AS entrega_resultado, en.ocurrido_en,
              en.foto_url, en.firma_url, en.observacion,
              en.motivo, en.registrada_por
         FROM paradas_ruta pr
         JOIN guias g   ON g.id = pr.guia_id
         JOIN ordenes o ON o.id = g.orden_id
         JOIN ventas ve ON ve.id = g.venta_id
         LEFT JOIN comunas co ON co.id = ve.comuna_id
         -- La ultima entrega de la parada. Es LATERAL y no un JOIN
         -- normal porque una parada reintentada tiene varias filas en
         -- 'entregas', y lo que vale es la ultima: un JOIN devolveria
         -- la parada repetida, una vez por intento.
         LEFT JOIN LATERAL (
           SELECT e.resultado, e.ocurrido_en, e.foto_url, e.firma_url,
                  e.observacion,
                  m.nombre AS motivo,
                  u.nombre AS registrada_por
             FROM entregas e
             LEFT JOIN motivos_entrega_fallida m ON m.id = e.motivo_id
             LEFT JOIN usuarios u ON u.id = e.registrada_por
            WHERE e.parada_id = pr.id
            ORDER BY e.ocurrido_en DESC, e.id DESC
            LIMIT 1
         ) en ON true
        WHERE pr.ruta_id = $1
        ORDER BY pr.secuencia`,
      [id],
    );

    return {
      id: Number(r.id),
      codigo: r.codigo,
      estado: r.estado,
      fecha: r.fecha,
      salidaEn: r.salida_en,
      cierreEn: r.cierre_en,
      vehiculo: { id: Number(r.vehiculo_id), patente: r.patente },
      conductor: r.conductor_id
        ? { id: Number(r.conductor_id), nombre: r.conductor }
        : null,
      paradas: paradas.map((p) => ({
        id: Number(p.id),
        secuencia: Number(p.secuencia),
        resuelta: p.resuelta,
        entregada: p.entregada,
        guia: p.guia,
        orden: { id: Number(p.orden_id), codigo: p.orden },
        destinatario: p.destinatario,
        direccion: p.direccion_destino,
        comuna: p.comuna,
        telefono: p.telefono_destino,
        ventanaDesde: p.ventana_desde,
        ventanaHasta: p.ventana_hasta,
        /**
         * Lo que registro el conductor, o null si la parada no tiene
         * resultado todavia. Las URL van tal cual quedaron guardadas:
         * se abren sin cabecera de sesion, igual que las fotos de las
         * incidencias de bodega.
         */
        entrega: p.entrega_resultado
          ? {
              resultado: p.entrega_resultado,
              ocurridoEn: p.ocurrido_en,
              fotoUrl: p.foto_url,
              firmaUrl: p.firma_url,
              observacion: p.observacion,
              motivo: p.motivo,
              registradaPor: p.registrada_por,
            }
          : null,
      })),
    };
  }

  /** POST /api/v2/rutas */
  async crear(cuerpo: any, usuarioId: string) {
    // El detalle se arma DESPUES de confirmar la transaccion.
    //
    // 'obtener' consulta con otra conexion del pool, asi que dentro de
    // la transaccion no ve la ruta recien insertada y responde 404
    // «Esa ruta no existe» sobre una ruta que si se creo.
    const rutaId = await this.bd.enTransaccion(async (cliente) => {
      // El codigo lo pone la API porque crear_ruta lo exige y no lo
      // genera. RT-<aaaammdd>-<n> deja ver de un vistazo de que dia es
      // una ruta, que es como las nombra la operacion.
      let codigo = String(cuerpo?.codigo ?? '').trim();
      if (!codigo) {
        const fecha = String(cuerpo?.fecha ?? '').replace(/-/g, '') ||
          new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const n = await cliente.query(
          `SELECT count(*) + 1 AS n FROM rutas WHERE fecha = $1::date`,
          [cuerpo?.fecha ?? new Date().toISOString().slice(0, 10)],
        );
        codigo = `RT-${fecha}-${n.rows[0].n}`;
      }

      let rutaId: number;
      try {
        const r = await cliente.query(
          `SELECT crear_ruta($1::text, $2::bigint, $3::bigint,
                             $4::date, $5::bigint) AS id`,
          [codigo, cuerpo.vehiculo_id, cuerpo.conductor_id,
           cuerpo.fecha, usuarioId],
        );
        rutaId = Number(r.rows[0].id);
      } catch (e: any) {
        throw this.traducir(e);
      }

      // Las ordenes, si vinieron. Van una por una y en el orden en que
      // llegaron: ese orden es la secuencia de paradas, o sea el
      // recorrido que va a hacer el camion.
      const ordenes: any[] = Array.isArray(cuerpo?.ordenes) ? cuerpo.ordenes : [];
      for (const ordenId of ordenes) {
        try {
          await cliente.query(
            'SELECT asignar_orden_ruta($1::bigint, $2::bigint, $3::bigint)',
            [Number(ordenId), rutaId, usuarioId],
          );
        } catch (e: any) {
          throw this.traducir(e);
        }
      }

      return rutaId;
    }, usuarioId);

    return this.obtener(rutaId);
  }

  /** POST /api/v2/rutas/:id/ordenes */
  async asignar(rutaId: number, cuerpo: any, usuarioId: string) {
    const ordenes: any[] = Array.isArray(cuerpo?.ordenes)
      ? cuerpo.ordenes
      : [cuerpo?.orden_id];

    await this.bd.enTransaccion(async (cliente) => {
      for (const ordenId of ordenes.filter(Boolean)) {
        try {
          await cliente.query(
            'SELECT asignar_orden_ruta($1::bigint, $2::bigint, $3::bigint)',
            [Number(ordenId), rutaId, usuarioId],
          );
        } catch (e: any) {
          throw this.traducir(e);
        }
      }
    }, usuarioId);

    // Fuera de la transaccion, por lo mismo que en crear().
    return this.obtener(rutaId);
  }

  /**
   * POST /api/v2/rutas/:id/cerrar
   *
   * Desde la web, que es donde la base permite cerrar: cerrar_ruta
   * exige despachador o administrador con acceso web. El conductor
   * termina su recorrido pero no cierra la ruta.
   */
  async cerrar(rutaId: number, usuarioId: string) {
    await this.bd.enTransaccion(async (cliente) => {
      try {
        await cliente.query('SELECT cerrar_ruta($1::bigint, $2::bigint)',
          [rutaId, Number(usuarioId)]);
      } catch (e: any) {
        throw this.traducir(e);
      }
    }, usuarioId);
    return this.obtener(rutaId);
  }

  /** Los mensajes de la base, a codigos estables. */
  private traducir(e: any) {
    const texto = String(e?.message ?? '').toLowerCase();
    const dice = (t: string) => texto.includes(t);

    if (dice('permission denied')) {
      return errorConCodigo(403, 'Forbidden',
        'Ese usuario no tiene permiso para planificar rutas.',
        CODIGOS.SIN_PERMISO);
    }
    if (dice('no existe') && dice('ruta')) {
      return errorConCodigo(404, 'Not Found', e.message, CODIGOS.SIN_RUTA);
    }
    if (dice('no existe') && dice('orden')) {
      return errorConCodigo(404, 'Not Found', e.message, CODIGOS.ORDEN_NO_EXISTE);
    }
    if (dice('ya') && dice('ruta')) {
      return errorConCodigo(409, 'Conflict', e.message, CODIGOS.ORDEN_YA_EN_RUTA);
    }
    if (dice('estado') || dice('cerrada') || dice('iniciada')) {
      return errorConCodigo(409, 'Conflict', e.message, CODIGOS.RUTA_NO_INICIADA);
    }
    return errorConCodigo(422, 'Unprocessable Entity',
      e?.message ?? 'No se pudo completar la operación.',
      CODIGOS.SIN_RUTA);
  }
}
