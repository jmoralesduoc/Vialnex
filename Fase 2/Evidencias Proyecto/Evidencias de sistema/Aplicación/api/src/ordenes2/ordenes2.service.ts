import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { calcularAvance } from './avance';
import { CODIGOS, conCodigo, errorConCodigo } from '../comun/codigos-error';

/** Estados válidos de una orden, según el CHECK vn_orden_estado. */
export const ESTADOS_ORDEN = [
  'en_bodega',
  'carga_confirmada',
  'carga_parcial',
  'en_ruta',
  'cerrada',
  'cancelada',
] as const;

/** Estados válidos de una posición, según posiciones_estado_check. */
export const ESTADOS_POSICION = [
  'pendiente',
  'cargada',
  'sin_stock',
  'danada',
] as const;

const TAMANO_MAXIMO = 200;
const TAMANO_POR_DEFECTO = 50;

@Injectable()
export class Ordenes2Service {
  constructor(private readonly bd: BaseDatosService) {}

  /**
   * Columnas de una orden en el listado.
   *
   * El avance sale de la vista v_avance_bodega, que ya existe en la
   * base. Calcularlo acá con subconsultas daría el mismo resultado y
   * duplicaría la definición: el día que cambie qué cuenta como
   * "excluida", habría que acordarse de los dos lugares.
   */
  private readonly COLUMNAS = `
      o.id,
      o.codigo,
      o.estado,
      o.creada_en,
      o.carga_confirmada_en,
      o.ruta_id,
      o.orden_origen_id,
      o.observaciones,
      u.nombre  AS creada_por_nombre,
      o.creada_por,
      r.codigo  AS ruta_codigo,
      origen.codigo AS orden_origen_codigo,
      o.vehiculo_carga_id,
      vc.patente AS vehiculo_carga_patente,
      o.asignada_a,
      asig.nombre AS asignada_nombre,
      o.asignada_en,
      av.posiciones,
      av.cargadas,
      av.pendientes,
      av.excluidas,
      av.bultos,
      av.bultos_cargados,
      rep.id     AS reposicion_id,
      rep.codigo AS reposicion_codigo,
      -- Las dos exclusiones por separado. No se tocan 'v_avance_bodega'
      -- —es de Bernardo— sino que se cuentan aparte: la vista sigue
      -- siendo la fuente de todo lo demas.
      (SELECT count(*) FROM posiciones px
        WHERE px.orden_id = o.id AND px.estado = 'sin_stock') AS sin_stock,
      (SELECT count(*) FROM posiciones px
        WHERE px.orden_id = o.id AND px.estado = 'danada')    AS danadas`;

  private readonly DESDE = `
      ordenes o
      JOIN usuarios u          ON u.id = o.creada_por
      LEFT JOIN rutas r        ON r.id = o.ruta_id
      LEFT JOIN ordenes origen ON origen.id = o.orden_origen_id
      -- La hija: la reposicion que salio de esta orden. No duplica
      -- filas porque vn_una_reposicion es un indice UNICO sobre
      -- orden_origen_id: cada orden tiene a lo sumo una.
      LEFT JOIN ordenes rep    ON rep.orden_origen_id = o.id
      LEFT JOIN vehiculos vc   ON vc.id = o.vehiculo_carga_id
      LEFT JOIN usuarios asig  ON asig.id = o.asignada_a
      LEFT JOIN v_avance_bodega av ON av.orden_id = o.id`;

  // ------------------------------------------------------------------

  /** GET /api/v2/ordenes */
  async listar(consulta: Record<string, any>) {
    const condiciones: string[] = [];
    const valores: any[] = [];

    // Los valores van SIEMPRE como parámetros, nunca concatenados: un
    // código de orden con una comilla rompería la consulta, y eso es
    // exactamente la puerta de una inyección.
    const agregar = (sql: string, valor: any) => {
      valores.push(valor);
      condiciones.push(sql.replace('?', `$${valores.length}`));
    };

    // estado admite varios separados por coma: ?estado=en_bodega,carga_parcial
    if (consulta.estado) {
      const estados = String(consulta.estado)
        .split(',')
        .map((e) => e.trim())
        .filter(Boolean);
      if (estados.length) agregar('o.estado = ANY(?::varchar[])', estados);
    }

    if (consulta.codigo) {
      // Búsqueda parcial e insensible a mayúsculas. El % va en el
      // parámetro, no en el SQL: así el valor sigue siendo un dato.
      agregar('o.codigo ILIKE ?', `%${String(consulta.codigo).trim()}%`);
    }

    if (consulta.ruta_id) agregar('o.ruta_id::text = ?', String(consulta.ruta_id));

    // ?asignada_a=yo es la consulta principal del teléfono: «qué me
    // toca cargar». El 'yo' lo traduce el controlador al id del token,
    // así que nadie puede pedir las órdenes de otra persona cambiando
    // un número en la URL.
    if (consulta.asignada_a === 'nadie') {
      condiciones.push('o.asignada_a IS NULL');
    } else if (consulta.asignada_a) {
      agregar('o.asignada_a::text = ?', String(consulta.asignada_a));
    }

    if (consulta.desde) agregar('o.creada_en >= ?::timestamptz', consulta.desde);
    if (consulta.hasta) {
      // hasta es inclusivo: el usuario que escribe 2026-10-16 espera
      // ver lo de ese día. Sin el +1 día, una orden de las 14:00 queda
      // fuera porque 2026-10-16 significa medianoche.
      agregar("o.creada_en < (?::date + INTERVAL '1 day')", consulta.hasta);
    }

    // Reposiciones: ?reposicion=true trae solo las que vienen de otra
    if (consulta.reposicion === 'true') condiciones.push('o.orden_origen_id IS NOT NULL');
    if (consulta.reposicion === 'false') condiciones.push('o.orden_origen_id IS NULL');

    const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

    const tamano = Math.min(
      Math.max(parseInt(consulta.tamano, 10) || TAMANO_POR_DEFECTO, 1),
      TAMANO_MAXIMO,
    );
    const pagina = Math.max(parseInt(consulta.pagina, 10) || 1, 1);

    const total = await this.bd.consultarUna<{ n: number }>(
      `SELECT count(*) AS n FROM ordenes o ${donde.replace(/\bo\./g, 'o.')}`,
      valores,
    );

    const filas = await this.bd.consultar(
      `SELECT ${this.COLUMNAS}
         FROM ${this.DESDE}
         ${donde}
        ORDER BY o.creada_en DESC, o.id DESC
        LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, tamano, (pagina - 1) * tamano],
    );

    return {
      datos: filas.map((f) => this.armarOrden(f)),
      total: Number(total?.n ?? 0),
      pagina,
      tamano,
    };
  }

  /** GET /api/v2/ordenes/:id — acepta el id numérico o el código */
  async obtener(idOCodigo: string) {
    const orden = await this.bd.consultarUna(
      `SELECT ${this.COLUMNAS}
         FROM ${this.DESDE}
        WHERE o.id::text = $1 OR upper(o.codigo) = upper($1)`,
      [String(idOCodigo)],
    );
    if (!orden) {
      throw new NotFoundException(`No existe la orden ${idOCodigo}`);
    }

    const id = orden.id;

    const guias = await this.bd.consultar(
      `SELECT g.id, g.numero, g.archivo_url,
              v.id AS venta_id,
              v.destinatario, v.direccion_destino, v.comuna_destino,
              v.telefono_destino, v.fecha_programada,
              v.ventana_desde, v.ventana_hasta,
              c.nombre AS cliente,
              z.nombre AS zona
         FROM guias g
         JOIN ventas v   ON v.id = g.venta_id
         JOIN clientes c ON c.id = v.cliente_id
         JOIN zonas z    ON z.id = v.zona_id
        WHERE g.orden_id = $1
        ORDER BY g.numero`,
      [id],
    );

    const posiciones = await this.bd.consultar(
      `SELECT p.id, p.guia_id, p.codigo_barras, p.cantidad_bultos,
              p.estado, p.foto_url, p.marcada_en, p.observaciones,
              m.nombre AS marcada_por_nombre,
              d.descripcion,
              d.cantidad, d.largo_cm, d.ancho_cm, d.alto_cm, d.peso_kg,
              g.numero AS guia_numero
         FROM posiciones p
         JOIN detalle_ventas d ON d.id = p.detalle_venta_id
         JOIN guias g          ON g.id = p.guia_id
         LEFT JOIN usuarios m  ON m.id = p.marcada_por
        WHERE p.orden_id = $1
        ORDER BY g.numero, p.id`,
      [id],
    );

    // Quién la canceló, cuándo y por qué. Sale del historial que escribe
    // cancelar_orden (petición 30): la observación llega como
    // 'Cancelada: <motivo>' y se le quita el prefijo. Se toma la última
    // fila por si el historial trae más de una. Solo lectura.
    let cancelacion: { motivo: string | null; por: string | null; en: string } | null =
      null;
    if (orden.estado === 'cancelada') {
      cancelacion = await this.bd.consultarUna(
        `SELECT CASE WHEN e.observacion LIKE 'Cancelada: %'
                     THEN substr(e.observacion, 12)
                     ELSE e.observacion END AS motivo,
                u.nombre      AS por,
                e.cambiado_en AS en
           FROM orden_estados e
           LEFT JOIN usuarios u ON u.id = e.cambiado_por
          WHERE e.orden_id = $1 AND e.estado = 'cancelada'
          ORDER BY e.cambiado_en DESC, e.id DESC
          LIMIT 1`,
        [id],
      );
    }

    return {
      ...this.armarOrden(orden),
      cancelacion,
      guias,
      posiciones,
    };
  }

  /**
   * PATCH /api/v2/ordenes/:id/asignacion
   *
   * Asignar la orden a un bodeguero, o quitársela.
   *
   * Esto es lo que hace viable el candado. Con «solo el asignado puede
   * escanear», una orden asignada a quien no vino a trabajar deja la
   * carga detenida; este endpoint es la salida, y por eso es parte de
   * la misma decisión y no una mejora para después.
   *
   * Despacho o administración (lo controla puedeAsignarOrdenes en el
   * controlador): el bodeguero no se autoasigna órdenes. Si pudiera, el
   * candado no diría nada sobre quién debe cargar qué.
   */
  async asignar(idOCodigo: string, usuarioDestinoId: any, quienAsigna: string) {
    const orden = await this.bd.consultarUna<{
      id: string; codigo: string; estado: string;
    }>(
      `SELECT id, codigo, estado FROM ordenes
        WHERE id::text = $1 OR upper(codigo) = upper($1)`,
      [String(idOCodigo)],
    );
    if (!orden) {
      throw new NotFoundException(
        conCodigo(404, 'Not Found', `No existe la orden ${idOCodigo}`,
          CODIGOS.ORDEN_NO_EXISTE),
      );
    }
    if (orden.estado !== 'en_bodega') {
      throw new ConflictException(
        conCodigo(409, 'Conflict',
          `La orden ${orden.codigo} ya salió de bodega: reasignarla no ` +
            'cambiaría nada.',
          CODIGOS.ORDEN_CERRADA),
      );
    }

    // null o vacío = quitar la asignación. Es un caso real: una orden
    // mal asignada tiene que poder volver a quedar libre.
    const quitar =
      usuarioDestinoId === null || usuarioDestinoId === undefined ||
      String(usuarioDestinoId).trim() === '';

    let destino: { id: string; nombre: string } | null = null;
    if (!quitar) {
      destino = await this.bd.consultarUna<{ id: string; nombre: string }>(
        `SELECT u.id, u.nombre FROM usuarios u
          WHERE u.id::text = $1 AND u.activo AND u.movil`,
        [String(usuarioDestinoId)],
      );
      // Se exige u.movil: asignarle una carga a alguien que no puede
      // entrar a la app móvil es crear una orden que nadie va a poder
      // trabajar, y el error aparecería recién cuando esa persona
      // intente abrirla.
      if (!destino) {
        throw new NotFoundException(
          conCodigo(404, 'Not Found',
            'Esa persona no existe, está inactiva o no tiene acceso a la ' +
              'aplicación móvil.',
            CODIGOS.USUARIO_NO_EXISTE),
        );
      }
    }

    await this.bd.enTransaccion(
      (cliente) =>
        cliente.query(
          // Los tres parámetros van con su tipo escrito. Sin el
          // ::bigint de $3, Postgres lo deduce de la rama del CASE y lo
          // toma como texto: «column asignada_por is of type bigint but
          // expression is of type text». El id viaja como cadena desde
          // el token, así que acá hay que decirlo.
          `UPDATE ordenes
              SET asignada_a = $2::bigint,
                  asignada_en = CASE WHEN $2::bigint IS NULL THEN NULL ELSE now() END,
                  asignada_por = CASE WHEN $2::bigint IS NULL THEN NULL ELSE $3::bigint END
            WHERE id = $1`,
          [orden.id, destino ? destino.id : null, quienAsigna],
        ),
      quienAsigna,
    );

    return {
      mensaje: destino
        ? `Orden ${orden.codigo} asignada a ${destino.nombre}`
        : `Orden ${orden.codigo} sin asignar`,
      asignadaA: destino ? { id: Number(destino.id), nombre: destino.nombre } : null,
    };
  }

  /**
   * POST /api/v2/ordenes/:id/reposicion
   *
   * Genera la orden de reposición de una carga parcial. Es una llamada
   * a crear_reposicion() y una traducción de errores, nada más: quién
   * puede, en qué estado tiene que estar la orden y qué posiciones se
   * arrastran lo decide la función. No se valida nada de eso acá; si
   * hace falta una regla nueva, va en PL/pgSQL.
   *
   * El código se arma DENTRO de la misma consulta, no con un SELECT
   * previo: leerlo aparte y llamar después abre una ventana entre las
   * dos. Es la misma convención que usa registrar_entrega_detalle para
   * la reposición por devolución, con el left(..., 30) porque
   * ordenes.codigo es varchar(30).
   *
   * Si la orden no existe, la consulta no devuelve filas y la función
   * no llega a llamarse: eso es el 404.
   *
   * Va en enTransaccion con el usuario para que el historial de estados
   * de la orden nueva tenga autor.
   */
  async reposicion(idOrden: string, usuarioId: string) {
    let creada: { id: string } | null;
    try {
      creada = await this.bd.enTransaccion(async (cliente) => {
        const r = await cliente.query<{ id: string }>(
          // o.id::text y no $1::bigint: un id no numérico en la URL
          // tiene que dar 404, no un error de conversión que sale 500.
          `SELECT crear_reposicion(
                    o.id, $2::bigint, left(o.codigo || '-R', 30)) AS id
             FROM ordenes o
            WHERE o.id::text = $1`,
          [String(idOrden), String(usuarioId)],
        );
        return r.rows[0] ?? null;
      }, usuarioId);
    } catch (e: any) {
      throw this.traducirReposicion(e);
    }

    if (!creada) {
      throw errorConCodigo(404, 'Not Found', `No existe la orden ${idOrden}`,
        CODIGOS.ORDEN_NO_EXISTE);
    }

    return this.obtener(String(creada.id));
  }

  /**
   * Los mensajes de crear_reposicion, a códigos estables. Mismo patrón
   * que traducir() en rutas.service.ts: se ramifica por el texto que
   * levanta la función, y la app ramifica por el código.
   *
   * 'Código de orden obligatorio' no se traduce: no puede ocurrir,
   * porque el código lo manda esta misma consulta.
   */
  private traducirReposicion(e: any) {
    const texto = String(e?.message ?? '');
    const dice = (t: string) => texto.toLowerCase().includes(t);

    // Error de instalación, no del usuario: va primero y con un mensaje
    // que lo diga, para que no se confunda con un problema de rol.
    if (dice('permission denied for function')) {
      return errorConCodigo(403, 'Forbidden',
        'La API no tiene permiso para ejecutar crear_reposicion: falta ' +
          'aplicar la petición 28 en esta base.',
        CODIGOS.SIN_PERMISO);
    }
    if (e?.code === '23505' && e?.constraint === 'ordenes_codigo_key') {
      return errorConCodigo(409, 'Conflict',
        'Ya existe otra orden con el código que le corresponde a esta ' +
          'reposición.',
        CODIGOS.CODIGO_REPOSICION_EN_USO);
    }
    // Dos pulsaciones simultáneas: la función bloquea la orden original
    // con FOR UPDATE, así que la segunda debería ver la primera y caer
    // en 'ya tiene reposición'. Si aun así llega al índice único, es el
    // mismo caso para quien pulsó.
    if (e?.code === '23505' && e?.constraint === 'vn_una_reposicion') {
      return errorConCodigo(409, 'Conflict',
        'Esta orden ya generó su reposición.', CODIGOS.YA_TIENE_REPOSICION);
    }
    if (dice('orden original inexistente')) {
      return errorConCodigo(404, 'Not Found', 'No existe la orden.',
        CODIGOS.ORDEN_NO_EXISTE);
    }
    if (dice('solo despacho')) {
      return errorConCodigo(403, 'Forbidden',
        'Solo despacho o administración genera reposiciones.',
        CODIGOS.SIN_PERMISO);
    }
    if (dice('ya tiene reposición') || dice('ya tiene reposicion')) {
      return errorConCodigo(409, 'Conflict',
        'Esta orden ya generó su reposición.', CODIGOS.YA_TIENE_REPOSICION);
    }
    if (dice('solo una carga parcial')) {
      return errorConCodigo(409, 'Conflict',
        'Solo una carga que quedó incompleta genera reposición.',
        CODIGOS.NO_ES_CARGA_PARCIAL);
    }
    if (dice('no cumple las condiciones de parcial')) {
      return errorConCodigo(409, 'Conflict',
        'La carga original todavía tiene posiciones sin marcar.',
        CODIGOS.CARGA_INCONSISTENTE);
    }
    return e;
  }

  /**
   * POST /api/v2/ordenes/:id/cancelar
   *
   * Una llamada a cancelar_orden() y una traducción de errores, nada
   * más. Quién puede, desde qué estado, y que la venta vuelva a
   * 'registrada' y el motivo quede en orden_estados, lo decide y lo hace
   * la función (petición 30). No se valida nada de eso acá.
   *
   * El código se resuelve a id antes porque la función recibe bigint.
   * Va en enTransaccion con el usuario como las demás escrituras.
   */
  async cancelar(idOCodigo: string, usuarioId: string, motivo: string) {
    const orden = await this.bd.consultarUna<{ id: string }>(
      'SELECT id FROM ordenes WHERE id::text = $1 OR upper(codigo) = upper($1)',
      [String(idOCodigo)],
    );
    if (!orden) {
      throw errorConCodigo(404, 'Not Found', `No existe la orden ${idOCodigo}`,
        CODIGOS.ORDEN_NO_EXISTE);
    }

    try {
      await this.bd.enTransaccion(
        (cliente) =>
          cliente.query('SELECT cancelar_orden($1::bigint, $2::bigint, $3::text)', [
            orden.id,
            String(usuarioId),
            motivo,
          ]),
        usuarioId,
      );
    } catch (e: any) {
      throw this.traducirCancelacion(e);
    }

    return this.obtener(String(orden.id));
  }

  /**
   * Los mensajes de cancelar_orden, a códigos estables. Se compara por
   * inclusión porque Postgres puede anteponer contexto. Lo que no esté
   * en la lista sale tal cual: 500 y al log, sin inventarle un código.
   */
  private traducirCancelacion(e: any) {
    const texto = String(e?.message ?? '');
    const casos: [string, number, string, string, (typeof CODIGOS)[keyof typeof CODIGOS]][] = [
      ['Solo despacho o administración puede cancelar órdenes', 403, 'Forbidden',
        'Solo despacho o administración puede cancelar órdenes.', CODIGOS.SIN_PERMISO],
      ['Motivo de cancelación obligatorio', 400, 'Bad Request',
        'Falta el motivo de la cancelación.', CODIGOS.MOTIVO_INVALIDO],
      ['Motivo de cancelación demasiado largo', 400, 'Bad Request',
        'El motivo no puede pasar de 500 caracteres.', CODIGOS.MOTIVO_INVALIDO],
      ['Orden inexistente', 404, 'Not Found',
        'No existe la orden.', CODIGOS.ORDEN_NO_EXISTE],
      ['La orden ya está cancelada', 409, 'Conflict',
        'La orden ya está cancelada.', CODIGOS.ORDEN_YA_CANCELADA],
      ['Una reposición no se cancela', 409, 'Conflict',
        'Una reposición no se cancela.', CODIGOS.ES_REPOSICION],
      ['Solo se cancela una orden en bodega y sin ruta', 409, 'Conflict',
        'Solo se cancela una orden que está en bodega y sin ruta.',
        CODIGOS.ORDEN_NO_CANCELABLE],
      ['La orden tiene bultos escaneados: corregirlos antes de cancelar', 409, 'Conflict',
        'La orden tiene bultos escaneados: corríjalos antes de cancelar.',
        CODIGOS.TIENE_CARGA],
    ];
    const caso = casos.find(([t]) => texto.includes(t));
    if (!caso) return e;
    const [, estado, error, mensaje, codigo] = caso;
    return errorConCodigo(estado, error, mensaje, codigo);
  }

  /**
   * GET /api/v2/ordenes/:id/eventos
   *
   * La bitácora de la carga. Va aparte del detalle porque crece con
   * cada escaneo: una orden de 40 posiciones puede tener cien eventos,
   * y la pantalla de carga no los necesita para funcionar.
   */
  async eventos(idOCodigo: string) {
    const orden = await this.bd.consultarUna<{ id: string }>(
      'SELECT id FROM ordenes WHERE id::text = $1 OR upper(codigo) = upper($1)',
      [String(idOCodigo)],
    );
    if (!orden) throw new NotFoundException(`No existe la orden ${idOCodigo}`);

    return this.bd.consultar(
      `SELECT e.id, e.tipo, e.ocurrido_en, e.evidencia_url, e.observacion,
              e.posicion_id,
              p.codigo_barras,
              d.descripcion,
              u.nombre AS usuario
         FROM eventos_carga e
         JOIN posiciones p     ON p.id = e.posicion_id
         JOIN detalle_ventas d ON d.id = p.detalle_venta_id
         JOIN usuarios u       ON u.id = e.usuario_id
        WHERE p.orden_id = $1
        ORDER BY e.ocurrido_en DESC, e.id DESC`,
      [orden.id],
    );
  }

  // ------------------------------------------------------------------

  /**
   * Agrupa el avance en un objeto aparte.
   *
   * La consulta devuelve las columnas planas porque viene de un JOIN,
   * pero la aplicación muestra "12 de 18" como una unidad. Anidarlo acá
   * evita que cada pantalla arme el mismo objeto por su cuenta.
   *
   * COALESCE sobre el LEFT JOIN: una orden sin posiciones no aparece en
   * la vista y las columnas llegan en null. Sin esto, la barra de
   * avance de la aplicación recibe null y no se dibuja.
   */
  private armarOrden(f: Record<string, any>) {
    const {
      posiciones, cargadas, pendientes, excluidas, bultos, bultos_cargados,
      sin_stock, danadas,
      creada_por_nombre, ruta_codigo, orden_origen_codigo,
      vehiculo_carga_id, vehiculo_carga_patente,
      asignada_a, asignada_nombre, asignada_en,
      reposicion_id, reposicion_codigo, ...resto
    } = f;

    const totales = {
      posiciones: Number(posiciones ?? 0),
      cargadas: Number(cargadas ?? 0),
      pendientes: Number(pendientes ?? 0),
      excluidas: Number(excluidas ?? 0),
      bultos: Number(bultos ?? 0),
      bultosCargados: Number(bultos_cargados ?? 0),
      sinStock: Number(sin_stock ?? 0),
      danadas: Number(danadas ?? 0),
    };

    return {
      ...resto,
      creadaPor: { id: Number(f.creada_por), nombre: creada_por_nombre },
      rutaCodigo: ruta_codigo,
      ordenOrigenCodigo: orden_origen_codigo,
      /**
       * El vehículo en que se cargó, null mientras la orden está en
       * bodega. No es el de la ruta: ese es el planificado y vive en
       * rutaCodigo. Cuando difieren, la carga se pasó a otro camión.
       */
      vehiculoCarga:
        vehiculo_carga_id === null || vehiculo_carga_id === undefined
          ? null
          : { id: Number(vehiculo_carga_id), patente: vehiculo_carga_patente },
      /** El bodeguero responsable. null mientras nadie la tenga. */
      asignadaA:
        asignada_a === null || asignada_a === undefined
          ? null
          : { id: Number(asignada_a), nombre: asignada_nombre, desde: asignada_en },
      /**
       * La reposición que salió de esta orden, null si no hay. Con esto
       * la web muestra un enlace en vez del botón cuando ya se generó.
       */
      reposicion:
        reposicion_id === null || reposicion_id === undefined
          ? null
          : { id: Number(reposicion_id), codigo: reposicion_codigo },
      avance: calcularAvance(totales),
    };
  }
}
