import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { CODIGOS, conCodigo, errorConCodigo } from '../comun/codigos-error';
import { franjaDe, revisarFranjas, sugerirOrden } from './franjas';

/**
 * La ruta del conductor: salir, entregar y cerrar.
 *
 * ---------------------------------------------------------------------
 * LO QUE IMPONE LA BASE
 * ---------------------------------------------------------------------
 * La entrega la registra 'registrar_entrega_detalle', que a su vez
 * llama a 'registrar_entrega' de Bernardo. Esa funcion ya valida que la
 * ruta este en ejecucion, que quien registra sea el conductor asignado
 * con rol transporte, que haya fotografia, que la entrega exitosa lleve
 * firma y que la fallida lleve un motivo del catalogo.
 *
 * Aca NO se repiten esas validaciones: se traducen sus errores a los
 * codigos que la aplicacion entiende. Duplicarlas significaria dos
 * reglas que algun dia dejan de coincidir, y la que manda siempre
 * seria la de la base.
 *
 * ---------------------------------------------------------------------
 * EL CONDUCTOR SE IDENTIFICA POR 'personal', NO POR 'usuarios'
 * ---------------------------------------------------------------------
 * 'rutas.conductor_id' apunta a 'personal', y 'personal.usuario_id' es
 * unico. Una persona puede existir en personal sin cuenta de usuario
 * —alguien que no usa la aplicacion—, asi que el vinculo se busca
 * siempre en ese sentido y no al reves.
 */
@Injectable()
export class RutasService {
  constructor(private readonly bd: BaseDatosService) {}

  /** Estados en que una ruta todavia le interesa al conductor. */
  private readonly ABIERTAS = ['planificada', 'en_ruta'];

  private async personalDe(usuarioId: string) {
    const p = await this.bd.consultarUna<{ id: string; nombre: string }>(
      `SELECT id, nombre FROM personal
        WHERE usuario_id::text = $1 AND activo`,
      [String(usuarioId)],
    );
    if (!p) {
      throw new NotFoundException(
        conCodigo(
          404, 'Not Found',
          'Su cuenta no está asociada a una ficha de personal activa. ' +
            'Pida a administración que lo registre como conductor.',
          CODIGOS.SIN_PERSONAL,
        ),
      );
    }
    return p;
  }

  /**
   * GET /api/v2/rutas/mia
   *
   * La ruta abierta del conductor. Si tiene varias planificadas
   * —algo que el modelo permite— devuelve la mas proxima por fecha:
   * es la que va a trabajar hoy.
   */
  async mia(usuarioId: string) {
    const persona = await this.personalDe(usuarioId);

    const ruta = await this.bd.consultarUna<any>(
      `SELECT r.id, r.codigo, r.estado, r.fecha, r.salida_en, r.cierre_en,
              v.id AS vehiculo_id, v.patente, v.marca, v.modelo
         FROM rutas r
         JOIN vehiculos v ON v.id = r.vehiculo_id
        WHERE r.conductor_id::text = $1
          AND r.estado = ANY($2::text[])
        ORDER BY r.fecha, r.id
        LIMIT 1`,
      [persona.id, this.ABIERTAS],
    );

    if (!ruta) {
      throw new NotFoundException(
        conCodigo(
          404, 'Not Found',
          'No tiene una ruta asignada. Vuelva a consultar más tarde.',
          CODIGOS.SIN_RUTA,
        ),
      );
    }

    const paradas = await this.paradasDe(ruta.id);

    return {
      id: Number(ruta.id),
      codigo: ruta.codigo,
      estado: ruta.estado,
      fecha: ruta.fecha,
      salidaEn: ruta.salida_en,
      cierreEn: ruta.cierre_en,
      // Marca y modelo para la pantalla de confirmacion: con dos
      // patentes parecidas en el patio, es lo que deja al conductor
      // seguro de que subio al camion correcto.
      vehiculo: {
        id: Number(ruta.vehiculo_id),
        patente: ruta.patente,
        marca: ruta.marca,
        modelo: ruta.modelo,
      },
      // Lo que lleva encima, para mostrarlo junto a la patente sin que
      // la app tenga que sumar la lista.
      bultos: paradas.reduce((a: number, p: any) => a + p.bultos, 0),
      paradas,
    };
  }

  /**
   * POST /api/v2/rutas/:id/orden
   *
   * El conductor arma su recorrido. Puede mover lo que quiera salvo
   * dos cosas: una parada de la tarde no puede quedar antes de una de
   * la manana, y una parada ya resuelta no se mueve —el orden en que
   * se entrego es historia, no una preferencia.
   *
   * Con ?sugerir=true no hace falta mandar el orden: lo propone la API
   * agrupando por comuna. Ver franjas.ts sobre por que eso no es una
   * ruta optima.
   */
  async ordenar(rutaId: string, cuerpo: any, usuarioId: string) {
    const ruta = await this.exigirRuta(rutaId, usuarioId);
    const actuales = await this.paradasDe(rutaId);

    let orden: number[];
    if (cuerpo?.sugerir === true) {
      orden = sugerirOrden(actuales).map((p: any) => p.id);
    } else {
      orden = (Array.isArray(cuerpo?.paradas) ? cuerpo.paradas : []).map(Number);
    }

    if (orden.length !== actuales.length) {
      throw errorConCodigo(422, 'Unprocessable Entity',
        'Hay que mandar todas las paradas de la ruta, una sola vez cada una.',
        CODIGOS.DATOS_INVALIDOS);
    }
    const unicas = new Set(orden);
    const conocidas = new Set(actuales.map((p: any) => p.id));
    if (unicas.size !== orden.length ||
        orden.some((id) => !conocidas.has(id))) {
      throw errorConCodigo(422, 'Unprocessable Entity',
        'El orden trae paradas repetidas o que no son de esta ruta.',
        CODIGOS.DATOS_INVALIDOS);
    }

    const porId = new Map(actuales.map((p: any) => [p.id, p]));
    const propuesto = orden.map((id) => porId.get(id));

    // Lo ya entregado no se reordena.
    const resueltas = actuales.filter((p: any) => p.resuelta);
    for (let i = 0; i < resueltas.length; i++) {
      if (propuesto[i]?.id !== resueltas[i].id) {
        throw errorConCodigo(409, 'Conflict',
          'Las paradas ya entregadas no se pueden reordenar: van ' +
          'primero y en el orden en que se hicieron.',
          CODIGOS.PARADA_RESUELTA);
      }
    }

    const problema = revisarFranjas(propuesto as any);
    if (problema) {
      throw errorConCodigo(409, 'Conflict', problema, CODIGOS.FRANJA_INVALIDA);
    }

    await this.bd.enTransaccion(async (cliente) => {
      // En dos pasadas. 'secuencia' puede tener un indice unico por
      // ruta, y renumerar de a una chocaria con el valor que todavia
      // tiene otra parada. Correrlas a un rango alto primero deja el
      // camino libre.
      for (let i = 0; i < propuesto.length; i++) {
        await cliente.query(
          'UPDATE paradas_ruta SET secuencia = $2 WHERE id = $1',
          [propuesto[i].id, 1000 + i],
        );
      }
      for (let i = 0; i < propuesto.length; i++) {
        await cliente.query(
          'UPDATE paradas_ruta SET secuencia = $2 WHERE id = $1',
          [propuesto[i].id, i + 1],
        );
      }
    }, usuarioId);

    return { id: Number(ruta.id), codigo: ruta.codigo,
             paradas: await this.paradasDe(rutaId) };
  }

  private async paradasDe(rutaId: string) {
    const filas = await this.bd.consultar<any>(
      `SELECT pr.id, pr.secuencia,
              g.numero AS guia, o.codigo AS orden,
              ve.destinatario AS cliente,
              ve.direccion_destino AS direccion,
              coalesce(c.nombre, ve.comuna_destino) AS comuna,
              ve.telefono_destino, ve.ventana_desde, ve.ventana_hasta,
              -- Bultos que siguen arriba del camion: los cargados que
              -- todavia no tienen resultado de entrega.
              count(p.id) FILTER (
                WHERE p.estado = 'cargada'
                  AND NOT EXISTS (SELECT 1 FROM entregas_bultos eb
                                   WHERE eb.posicion_id = p.id)) AS bultos,
              EXISTS (SELECT 1 FROM entregas e
                       WHERE e.parada_id = pr.id) AS resuelta,
              EXISTS (SELECT 1 FROM entregas e
                       WHERE e.parada_id = pr.id
                         AND e.resultado = 'entregada') AS entregada
         FROM paradas_ruta pr
         JOIN guias g    ON g.id = pr.guia_id
         JOIN ordenes o  ON o.id = g.orden_id
         JOIN ventas ve  ON ve.id = g.venta_id
         LEFT JOIN comunas c ON c.id = ve.comuna_id
         LEFT JOIN posiciones p ON p.guia_id = g.id
        WHERE pr.ruta_id::text = $1
        GROUP BY pr.id, pr.secuencia, g.numero, o.codigo,
                 ve.destinatario, ve.direccion_destino, ve.comuna_destino,
                 ve.telefono_destino, ve.ventana_desde, ve.ventana_hasta, c.nombre
        ORDER BY pr.secuencia`,
      [String(rutaId)],
    );

    return filas.map((f) => ({
      id: Number(f.id),
      secuencia: Number(f.secuencia),
      cliente: f.cliente,
      direccion: f.direccion,
      comuna: f.comuna,
      telefono: f.telefono_destino,
      ventanaDesde: f.ventana_desde,
      ventanaHasta: f.ventana_hasta,
      franja: franjaDe(f.ventana_desde, f.ventana_hasta),
      guia: f.guia,
      orden: f.orden,
      bultos: Number(f.bultos),
      resuelta: f.resuelta,
      entregada: f.entregada,
    }));
  }

  /** La ruta existe, es de esta persona, y en el estado que se pide. */
  private async exigirRuta(
    rutaId: string,
    usuarioId: string,
    estadoEsperado?: string,
  ) {
    const persona = await this.personalDe(usuarioId);
    const ruta = await this.bd.consultarUna<any>(
      'SELECT id, codigo, estado, conductor_id FROM rutas WHERE id::text = $1',
      [String(rutaId)],
    );

    if (!ruta) {
      throw new NotFoundException(
        conCodigo(404, 'Not Found', 'Esa ruta no existe.', CODIGOS.SIN_RUTA),
      );
    }
    if (String(ruta.conductor_id) !== String(persona.id)) {
      throw errorConCodigo(403, 'Forbidden',
        'Esa ruta está asignada a otro conductor.',
        CODIGOS.NO_ES_SU_RUTA);
    }
    if (estadoEsperado && ruta.estado !== estadoEsperado) {
      // Dos salidas distintas: una ruta cerrada no se reabre, y una que
      // no arrancó se arregla iniciándola.
      const cerrada = ruta.estado === 'cerrada' || ruta.estado === 'cancelada';
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          cerrada
            ? `La ruta ${ruta.codigo} ya está ${ruta.estado}.`
            : estadoEsperado === 'en_ruta'
              ? 'La ruta todavía no se ha iniciado.'
              : 'La ruta ya está en ejecución.',
          cerrada
            ? CODIGOS.RUTA_TERMINADA
            : estadoEsperado === 'en_ruta'
              ? CODIGOS.RUTA_NO_INICIADA
              : CODIGOS.RUTA_YA_INICIADA,
        ),
      );
    }
    return ruta;
  }

  /**
   * POST /api/v2/rutas/:id/iniciar
   *
   * El camión salió. Las órdenes que lleva encima pasan a 'en_ruta', y
   * es ese estado el que después permite cerrarlas al entregar.
   */
  async iniciar(rutaId: string, usuarioId: string) {
    await this.exigirRuta(rutaId, usuarioId, 'planificada');

    await this.bd.enTransaccion(async (cliente) => {
      // iniciar_ruta es de Bernardo y comprueba el rol movil, el
      // estado y que la ruta traiga ordenes. Antes esto era un UPDATE
      // escrito aca, que es la misma regla en dos lugares: el dia que
      // la funcion cambie, el UPDATE sigue haciendo lo viejo.
      await cliente.query(
        'SELECT iniciar_ruta($1::bigint, $2::bigint)',
        [Number(rutaId), Number(usuarioId)],
      );
      // Por las paradas y no por ordenes.ruta_id: la parada es el
      // vínculo real entre la ruta y lo que se transporta, y así no
      // depende de que la planificación haya rellenado esa columna.
      await cliente.query(
        `UPDATE ordenes o
            SET estado = 'en_ruta',
                ruta_id = coalesce(o.ruta_id, $1::bigint)
          WHERE o.estado IN ('carga_confirmada', 'carga_parcial')
            AND EXISTS (SELECT 1
                          FROM guias g
                          JOIN paradas_ruta pr ON pr.guia_id = g.id
                         WHERE g.orden_id = o.id AND pr.ruta_id = $1::bigint)`,
        [String(rutaId)],
      );
    }, usuarioId);

    return this.mia(usuarioId);
  }

  /** POST /api/v2/rutas/:id/terminar */
  async terminar(rutaId: string, usuarioId: string) {
    await this.exigirRuta(rutaId, usuarioId, 'en_ruta');

    const pendientes = await this.bd.consultar<{ secuencia: number }>(
      `SELECT pr.secuencia
         FROM paradas_ruta pr
        WHERE pr.ruta_id::text = $1
          AND NOT EXISTS (SELECT 1 FROM entregas e WHERE e.parada_id = pr.id)
        ORDER BY pr.secuencia`,
      [String(rutaId)],
    );

    if (pendientes.length) {
      const lista = pendientes.map((p) => p.secuencia).join(', ');
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          pendientes.length === 1
            ? `Queda la parada ${lista} sin entrega registrada.`
            : `Quedan ${pendientes.length} paradas sin entrega registrada: ${lista}.`,
          CODIGOS.PARADAS_PENDIENTES,
        ),
      );
    }

    try {
      await this.bd.enTransaccion(
        (cliente) =>
          cliente.query('SELECT cerrar_ruta($1::bigint, $2::bigint)',
            [Number(rutaId), Number(usuarioId)]),
        usuarioId,
      );
    } catch (e: any) {
      // Sin traducir, cualquier negativa de la base salia como 500
      // 'Internal server error' y el conductor no sabia que hacer.
      throw this.traducir(e);
    }

    return this.mia(usuarioId).catch(() => ({
      mensaje: 'Ruta cerrada. No tiene otra ruta asignada.',
    }));
  }

  /**
   * POST /api/v2/rutas/:id/ubicaciones
   *
   * Guarda un punto GPS del camion. ':id' puede ser el numero de la
   * ruta (5) o su codigo (RT-20261126-1): el telefono conoce los dos.
   *
   * Solo el conductor asignado, y solo mientras la ruta esta 'en_ruta':
   * se sigue una ruta, no a una persona. Ni administracion ni despacho
   * pueden enviar por el; el dato es del telefono que va en el camion.
   *
   * Las coordenadas no se escriben en ningun log.
   */
  async registrarUbicacion(
    rutaRef: string,
    usuarioId: string,
    cuerpo: {
      latitud: number;
      longitud: number;
      precision_m?: number | null;
      capturada_en: string;
    },
  ) {
    const ref = String(rutaRef ?? '').trim();
    const porNumero = /^\d+$/.test(ref);
    const ruta = await this.bd.consultarUna<any>(
      `SELECT id, codigo, estado, conductor_id FROM rutas
        WHERE ${porNumero ? 'id = $1::bigint' : 'codigo = $1'}`,
      [ref],
    );
    if (!ruta) {
      throw errorConCodigo(404, 'Not Found', 'Esa ruta no existe.',
        CODIGOS.SIN_RUTA);
    }

    const persona = await this.personalDe(usuarioId);
    if (String(ruta.conductor_id) !== String(persona.id)) {
      throw errorConCodigo(403, 'Forbidden',
        'Solo el conductor asignado a la ruta puede enviar su ubicación.',
        CODIGOS.NO_ES_SU_RUTA);
    }
    this.exigirEnRuta(ruta);

    // Sin zona horaria, Postgres la leeria en la hora del servidor y el
    // punto quedaria corrido. Y un reloj adelantado no puede dejar
    // puntos "del futuro" que tapen a los reales en la ultima posicion.
    const conZona = /(Z|[+-]\d{2}:?\d{2})$/i.test(cuerpo.capturada_en);
    const capturada = Date.parse(cuerpo.capturada_en);
    if (!conZona || isNaN(capturada)) {
      throw errorConCodigo(400, 'Bad Request',
        'capturada_en debe ser una fecha ISO 8601 con zona horaria ' +
        '(por ejemplo 2026-11-26T12:18:51Z).',
        CODIGOS.DATOS_INVALIDOS);
    }
    if (capturada > Date.now() + this.TOLERANCIA_RELOJ_MS) {
      throw errorConCodigo(400, 'Bad Request',
        'capturada_en está en el futuro. Revise la hora del teléfono.',
        CODIGOS.DATOS_INVALIDOS);
    }

    // El estado se vuelve a exigir en el mismo INSERT: si despacho
    // cierra la ruta entre la lectura y la escritura, no entra el punto.
    const fila = await this.bd.enTransaccion(async (cliente) => {
      const r = await cliente.query(
        `INSERT INTO ubicaciones_ruta
                (ruta_id, registrado_por, latitud, longitud,
                 precision_m, capturada_en)
         SELECT r.id, $2::bigint, $3::numeric, $4::numeric,
                $5::numeric, $6::timestamptz
           FROM rutas r
          WHERE r.id = $1::bigint AND r.estado = 'en_ruta'
         RETURNING id, capturada_en, recibida_en`,
        [
          String(ruta.id),
          String(usuarioId),
          cuerpo.latitud,
          cuerpo.longitud,
          cuerpo.precision_m ?? null,
          cuerpo.capturada_en,
        ],
      );
      return r.rows[0];
    }, usuarioId);

    if (!fila) {
      const actual = await this.bd.consultarUna<any>(
        'SELECT id, codigo, estado FROM rutas WHERE id = $1::bigint',
        [String(ruta.id)],
      );
      this.exigirEnRuta(actual ?? { ...ruta, estado: 'cerrada' });
      throw errorConCodigo(409, 'Conflict',
        'La ruta cambió de estado. Vuelva a consultarla.',
        CODIGOS.RUTA_TERMINADA);
    }

    return {
      id: Number(fila.id),
      rutaId: Number(ruta.id),
      rutaCodigo: ruta.codigo,
      capturadaEn: fila.capturada_en,
      recibidaEn: fila.recibida_en,
    };
  }

  /** Cuanto puede ir adelantado el reloj del telefono. */
  private readonly TOLERANCIA_RELOJ_MS = 5 * 60 * 1000;

  private exigirEnRuta(ruta: { codigo: string; estado: string }) {
    if (ruta.estado === 'en_ruta') return;
    if (ruta.estado === 'planificada') {
      throw errorConCodigo(409, 'Conflict',
        'La ruta todavía no se ha iniciado.', CODIGOS.RUTA_NO_INICIADA);
    }
    throw errorConCodigo(409, 'Conflict',
      `La ruta ${ruta.codigo} ya está ${ruta.estado}.`,
      CODIGOS.RUTA_TERMINADA);
  }

  /** GET /api/v2/paradas/:id */
  async parada(paradaId: string, usuarioId: string) {
    const persona = await this.personalDe(usuarioId);

    const p = await this.bd.consultarUna<any>(
      `SELECT pr.id, pr.secuencia, r.id AS ruta_id, r.estado AS ruta_estado,
              r.conductor_id, g.id AS guia_id, g.numero AS guia,
              o.codigo AS orden,
              ve.destinatario AS cliente, ve.telefono_destino AS telefono,
              ve.direccion_destino AS direccion,
              coalesce(c.nombre, ve.comuna_destino) AS comuna,
              ve.observaciones,
              EXISTS (SELECT 1 FROM entregas e
                       WHERE e.parada_id = pr.id
                         AND e.resultado = 'entregada') AS entregada
         FROM paradas_ruta pr
         JOIN rutas r   ON r.id = pr.ruta_id
         JOIN guias g   ON g.id = pr.guia_id
         JOIN ordenes o ON o.id = g.orden_id
         JOIN ventas ve ON ve.id = g.venta_id
         LEFT JOIN comunas c ON c.id = ve.comuna_id
        WHERE pr.id::text = $1`,
      [String(paradaId)],
    );

    if (!p) {
      throw new NotFoundException(
        conCodigo(404, 'Not Found', 'Esa parada no existe.',
          CODIGOS.PARADA_NO_EXISTE),
      );
    }
    if (String(p.conductor_id) !== String(persona.id)) {
      // 403 y no 409: el cuerpo ya decia 403 y el estado decia 409.
      throw errorConCodigo(403, 'Forbidden',
        'Esa parada pertenece a la ruta de otro conductor.',
        CODIGOS.NO_ES_SU_RUTA);
    }

    const bultos = await this.bd.consultar<any>(
      `SELECT p.id, p.codigo_barras, p.cantidad_bultos, d.descripcion
         FROM posiciones p
         JOIN detalle_ventas d ON d.id = p.detalle_venta_id
        WHERE p.guia_id = $1
          AND p.estado = 'cargada'
          AND NOT EXISTS (SELECT 1 FROM entregas_bultos eb
                           WHERE eb.posicion_id = p.id)
        ORDER BY p.id`,
      [p.guia_id],
    );

    return {
      id: Number(p.id),
      secuencia: Number(p.secuencia),
      rutaId: Number(p.ruta_id),
      rutaEstado: p.ruta_estado,
      cliente: p.cliente,
      telefono: p.telefono,
      direccion: p.direccion,
      comuna: p.comuna,
      observaciones: p.observaciones,
      guia: p.guia,
      orden: p.orden,
      entregada: p.entregada,
      bultos: bultos.map((b) => ({
        posicion_id: Number(b.id),
        descripcion: b.descripcion,
        codigo_barras: b.codigo_barras,
        cantidad_bultos: Number(b.cantidad_bultos),
      })),
    };
  }

  /** GET /api/v2/motivos-entrega-fallida */
  async motivos() {
    const filas = await this.bd.consultar<any>(
      `SELECT id, nombre, responsabilidad
         FROM motivos_entrega_fallida
        ORDER BY responsabilidad, nombre`,
    );
    return filas.map((m) => ({
      id: Number(m.id),
      nombre: m.nombre,
      responsabilidad: m.responsabilidad,
    }));
  }

  /**
   * POST /api/v2/paradas/:id/entrega
   *
   * Toda la regla vive en la base. Aca solo se llama a la funcion y se
   * traduce lo que responde.
   */
  async entregar(paradaId: string, usuarioId: string, cuerpo: any) {
    await this.parada(paradaId, usuarioId); // existencia y pertenencia

    const bultos =
      cuerpo?.bultos === undefined || cuerpo?.bultos === null
        ? null
        : JSON.stringify(cuerpo.bultos);

    try {
      const fila = await this.bd.consultarUna<{ resultado: any }>(
        `SELECT registrar_entrega_detalle(
                  $1::bigint, $2::bigint, $3::text, $4::text, $5::text,
                  $6::bigint, $7::text, $8::jsonb) AS resultado`,
        [
          String(paradaId),
          String(usuarioId),
          cuerpo?.resultado ?? null,
          cuerpo?.foto_url ?? null,
          cuerpo?.firma_url ?? null,
          cuerpo?.motivo_id ?? null,
          cuerpo?.observacion ?? null,
          bultos,
        ],
      );
      return fila?.resultado;
    } catch (e: any) {
      throw this.traducir(e);
    }
  }

  /**
   * GET /api/v2/rutas/mias/cerradas?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
   *
   * El reporte del conductor: sus rutas cerradas entre dos fechas, con
   * el resultado de cada parada. El conductor sale del token, nunca de
   * un parametro: asi nadie consulta las rutas de otro. Mas de 31 dias
   * ya es un reporte de despacho, que tiene GET /v2/rutas.
   */
  async cerradas(usuarioId: string, desde: string, hasta: string) {
    const persona = await this.personalDe(usuarioId);

    const esFecha = (f: string) =>
      /^\d{4}-\d{2}-\d{2}$/.test(String(f ?? '')) && !isNaN(Date.parse(f));
    if (!esFecha(desde) || !esFecha(hasta)) {
      throw errorConCodigo(422, 'Unprocessable Entity',
        'Indique las fechas «desde» y «hasta» como AAAA-MM-DD.',
        CODIGOS.DATOS_INVALIDOS);
    }
    const dias = (Date.parse(hasta) - Date.parse(desde)) / 86400000;
    if (dias < 0) {
      throw errorConCodigo(422, 'Unprocessable Entity',
        'La fecha «desde» no puede ser posterior a «hasta».',
        CODIGOS.DATOS_INVALIDOS);
    }
    if (dias > 30) {
      throw errorConCodigo(422, 'Unprocessable Entity',
        'El reporte abarca como máximo 31 días.', CODIGOS.DATOS_INVALIDOS);
    }

    const rutas = await this.bd.consultar<any>(
      `SELECT r.id, r.codigo, r.fecha, r.salida_en, r.cierre_en,
              v.patente, v.marca, v.modelo
         FROM rutas r
         JOIN vehiculos v ON v.id = r.vehiculo_id
        WHERE r.conductor_id::text = $1
          AND r.estado = 'cerrada'
          AND r.fecha BETWEEN $2::date AND $3::date
        ORDER BY r.fecha DESC, r.id DESC`,
      [String(persona.id), desde, hasta],
    );
    if (!rutas.length) return { desde, hasta, total: 0, datos: [] };

    // Una ruta cerrada tiene una entrega por parada (registrar_entrega
    // rechaza la segunda): el JOIN con entregas no duplica filas. Los
    // bultos van en bultos fisicos, como bultos_entregados de la entrega.
    const paradas = await this.bd.consultar<any>(
      `SELECT pr.ruta_id, pr.id, pr.secuencia,
              ve.destinatario AS cliente,
              coalesce(c.nombre, ve.comuna_destino) AS comuna,
              g.numero AS guia,
              e.resultado, m.nombre AS motivo,
              coalesce(sum(p.cantidad_bultos)
                FILTER (WHERE eb.resultado = 'entregada'), 0) AS entregados,
              coalesce(sum(p.cantidad_bultos)
                FILTER (WHERE eb.resultado = 'devuelta'), 0) AS devueltos
         FROM paradas_ruta pr
         JOIN guias g    ON g.id = pr.guia_id
         JOIN ventas ve  ON ve.id = g.venta_id
         LEFT JOIN comunas c ON c.id = ve.comuna_id
         JOIN entregas e ON e.parada_id = pr.id
         LEFT JOIN motivos_entrega_fallida m ON m.id = e.motivo_id
         LEFT JOIN entregas_bultos eb ON eb.entrega_id = e.id
         LEFT JOIN posiciones p ON p.id = eb.posicion_id
        WHERE pr.ruta_id = ANY($1::bigint[])
        GROUP BY pr.ruta_id, pr.id, pr.secuencia, ve.destinatario, c.nombre,
                 ve.comuna_destino, g.numero, e.resultado, m.nombre
        ORDER BY pr.ruta_id, pr.secuencia`,
      [rutas.map((r) => Number(r.id))],
    );

    const porRuta = new Map<number, any[]>();
    for (const f of paradas) {
      const id = Number(f.ruta_id);
      if (!porRuta.has(id)) porRuta.set(id, []);
      porRuta.get(id)!.push({
        id: Number(f.id),
        secuencia: Number(f.secuencia),
        cliente: f.cliente,
        comuna: f.comuna,
        guia: f.guia,
        resultado: f.resultado,
        motivo: f.motivo,
        bultosEntregados: Number(f.entregados),
        bultosDevueltos: Number(f.devueltos),
      });
    }

    return {
      desde,
      hasta,
      total: rutas.length,
      datos: rutas.map((r) => ({
        id: Number(r.id),
        codigo: r.codigo,
        fecha: r.fecha,
        salidaEn: r.salida_en,
        cierreEn: r.cierre_en,
        vehiculo: { patente: r.patente, marca: r.marca, modelo: r.modelo },
        paradas: porRuta.get(Number(r.id)) ?? [],
      })),
    };
  }

  /**
   * Los mensajes de las funciones de la base son texto plano. Se
   * convierten a codigos estables para que la aplicacion ramifique por
   * codigo y no por la redaccion, que puede cambiar.
   */
  private traducir(e: any) {
    const texto = String(e?.message ?? '');
    const dice = (t: string) => texto.toLowerCase().includes(t);

    if (dice('ruta no está en ejecución') || dice('ruta no esta en ejecucion')) {
      return new ConflictException(
        conCodigo(409, 'Conflict',
          'La ruta todavía no se ha iniciado.', CODIGOS.RUTA_NO_INICIADA));
    }
    // Las otras negativas de cerrar_ruta, que tambien llegaban como 500.
    if (dice('sin intento de entrega')) {
      return new ConflictException(
        conCodigo(409, 'Conflict',
          'Quedan paradas sin entrega registrada.',
          CODIGOS.PARADAS_PENDIENTES));
    }
    if (dice('ruta sin paradas')) {
      return new ConflictException(
        conCodigo(409, 'Conflict',
          'La ruta no tiene paradas.', CODIGOS.PARADAS_PENDIENTES));
    }
    if (dice('ya fue entregada')) {
      return new ConflictException(
        conCodigo(409, 'Conflict',
          'Esa parada ya tiene una entrega registrada.',
          CODIGOS.PARADA_YA_ENTREGADA));
    }
    // 'cerrar_ruta' exige despachador o administrador con acceso web:
    // el conductor termina su recorrido pero no cierra la ruta. Sin
    // este caso, la negativa llegaba como 500.
    // 'Solo despacho o administración puede cerrar ruta' no dice
    // «despachador»: sin 'solo despacho' tambien salia como 500.
    if (dice('permission denied') || dice('sin permiso') ||
        dice('no tiene permiso') || dice('despachador') ||
        dice('solo despacho') || dice('puede cerrar')) {
      return errorConCodigo(403, 'Forbidden',
        'Tus entregas quedaron registradas. El cierre de la ruta lo ' +
        'hace despacho desde la página web.',
        CODIGOS.SIN_PERMISO);
    }
    if (dice('usuario no asignado')) {
      return errorConCodigo(403, 'Forbidden',
        'Esa ruta está asignada a otro conductor.', CODIGOS.NO_ES_SU_RUTA);
    }
    if (dice('fotografía') || dice('fotografia') || dice('firma')) {
      return new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity', texto, CODIGOS.FALTA_EVIDENCIA));
    }
    if (dice('motivo')) {
      return new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity', texto, CODIGOS.MOTIVO_INVALIDO));
    }
    if (dice('sin indicar') || dice('no pertenecen')) {
      return new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity', texto,
          CODIGOS.BULTOS_SIN_RESPUESTA));
    }
    if (dice('resultado de entrega inválido') || dice('invalido')) {
      return new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity',
          'El resultado debe ser "entregada" o "fallida".',
          CODIGOS.MOTIVO_INVALIDO));
    }
    return e;
  }
}
