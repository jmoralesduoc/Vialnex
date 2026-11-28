import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PoolClient } from 'pg';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { CODIGOS, conCodigo, errorConCodigo } from '../comun/codigos-error';

/**
 * Ventas y generacion de ordenes de transporte.
 *
 * ---------------------------------------------------------------------
 * TODA LA REGLA VIVE EN LA BASE
 * ---------------------------------------------------------------------
 * 'registrar_venta' cotiza cada producto con 'cotizar_producto', que
 * clasifica el bulto en su tramo y busca la tarifa vigente de la zona.
 * 'generar_orden_venta' exige una posicion por cada linea de la venta,
 * con su codigo de barras, y marca la venta como confirmada.
 *
 * Este servicio no calcula precios ni decide tramos: arma los
 * parametros, llama, y traduce los errores. Reimplementar la tarifa
 * aca significaria dos formulas que algun dia dejan de coincidir, y la
 * que manda es siempre la de la base.
 *
 * ---------------------------------------------------------------------
 * LO QUE SI RESUELVE ESTE SERVICIO
 * ---------------------------------------------------------------------
 * Tres cosas que 'registrar_venta' no hace y la pantalla necesita:
 *
 *   1. El cliente. La funcion exige un cliente que ya exista; el
 *      archivo de carga trae RUT y razon social, asi que hay que
 *      buscarlo y crearlo si es nuevo.
 *   2. La comuna. La funcion recibe la ZONA, no la comuna, y deja
 *      'ventas.comuna_id' en null. Sin eso el conductor no ve a que
 *      comuna va la entrega. Se completa despues de crear la venta, con
 *      la comuna que determino esa zona, de modo que la clave foranea
 *      compuesta (comuna_id, zona_id) siga cuadrando.
 *   3. Los codigos de barras. 'generar_orden_venta' los exige y no los
 *      inventa. Si la venta no los trae, se generan aca.
 */
@Injectable()
export class VentasService {
  constructor(private readonly bd: BaseDatosService) {}

  // -------------------------------------------------------------------
  // Catalogo: la comuna decide la zona
  // -------------------------------------------------------------------
  private async comunaDe(cliente: PoolClient, nombre: string) {
    const fila = await cliente.query(
      `SELECT c.id, c.nombre, c.zona_id, z.nombre AS zona
         FROM comunas c JOIN zonas z ON z.id = c.zona_id
        WHERE c.activa
          AND c.nombre_normalizado =
              lower(translate(btrim($1), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'))
        LIMIT 1`,
      [String(nombre ?? '').trim()],
    );
    if (!fila.rows.length) {
      throw new UnprocessableEntityException(
        conCodigo(
          422, 'Unprocessable Entity',
          `La comuna "${nombre}" no está en el catálogo.`,
          CODIGOS.COMUNA_NO_EXISTE,
        ),
      );
    }
    return fila.rows[0];
  }

  /**
   * Busca el cliente por RUT y lo crea si no estaba.
   *
   * Se compara por el RUT sin puntos ni guion: el mismo cliente llega
   * escrito de tres formas distintas segun quien cargue el archivo, y
   * sin normalizar terminariamos con tres clientes para una empresa.
   */
  private async clienteDe(
    cliente: PoolClient,
    rut: string,
    nombre: string,
  ): Promise<number> {
    const limpio = String(rut ?? '').replace(/[.\s-]/g, '').toUpperCase();
    if (!limpio) {
      throw new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity',
          'El RUT del cliente es obligatorio.', CODIGOS.CLIENTE_NO_EXISTE),
      );
    }

    const existente = await cliente.query(
      `SELECT id FROM clientes
        WHERE upper(replace(replace(replace(rut, '.', ''), '-', ''), ' ', '')) = $1
        ORDER BY id LIMIT 1`,
      [limpio],
    );
    if (existente.rows.length) return Number(existente.rows[0].id);

    const creado = await cliente.query(
      `INSERT INTO clientes (nombre, rut, activo) VALUES ($1, $2, TRUE)
       RETURNING id`,
      [String(nombre ?? '').trim() || `Cliente ${rut}`, String(rut).trim()],
    );
    return Number(creado.rows[0].id);
  }

  /**
   * Un EAN-13 valido a partir del id de la linea.
   *
   * Solo para ventas cargadas sin codigo. Cuando el archivo los trae
   * —que es el caso real, porque la etiqueta ya existe en el galpon— se
   * usan los del archivo y esto no se toca.
   */
  private ean13(semilla: number): string {
    const base = `78${String(semilla).padStart(10, '0')}`.slice(0, 12);
    const suma = [...base].reduce(
      (acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0,
    );
    return base + String((10 - (suma % 10)) % 10);
  }

  // -------------------------------------------------------------------
  // POST /api/v2/ventas
  // -------------------------------------------------------------------
  /** GET /api/v2/ventas/:id — el detalle, con sus lineas y su neto. */
  async obtener(id: number) {
    return this.bd.enTransaccion(async (cliente) => {
      const existe = await cliente.query(
        'SELECT 1 FROM ventas WHERE id = $1', [id],
      );
      if (!existe.rowCount) {
        throw new NotFoundException(
          conCodigo(404, 'Not Found', 'Esa venta no existe.',
            CODIGOS.VENTA_NO_EXISTE),
        );
      }
      return this.detalle(cliente, id);
    });
  }

  async crear(cuerpo: any, usuarioId: string) {
    return this.bd.enTransaccion(async (cliente) => {
      const venta = await this.crearUna(cliente, cuerpo, usuarioId);
      return this.detalle(cliente, venta);
    }, usuarioId);
  }

  /** El alta de una venta, reutilizable desde la carga masiva. */
  private async crearUna(
    cliente: PoolClient,
    v: any,
    usuarioId: string,
  ): Promise<number> {
    if (!Array.isArray(v?.productos) || !v.productos.length) {
      throw new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity',
          'La venta no trae productos.', CODIGOS.VENTA_SIN_PRODUCTOS),
      );
    }

    const comuna = await this.comunaDe(cliente, v.comuna);
    const clienteId = v.cliente_id
      ? Number(v.cliente_id)
      : await this.clienteDe(cliente, v.rut_cliente, v.cliente);

    let ventaId: number;
    try {
      const r = await cliente.query(
        `SELECT registrar_venta($1::bigint, $2::bigint, $3::bigint,
                                $4::text, $5::text, $6::date,
                                $7::jsonb, $8::jsonb) AS id`,
        [
          clienteId,
          usuarioId,
          comuna.zona_id,
          v.destinatario ?? v.cliente,
          v.direccion,
          v.fecha_despacho,
          JSON.stringify(v.productos),
          JSON.stringify(v.recargos ?? []),
        ],
      );
      ventaId = Number(r.rows[0].id);
    } catch (e: any) {
      throw this.traducir(e);
    }

    // Lo que registrar_venta no guarda y la operacion necesita.
    //
    // La comuna va junto con la zona que ella misma determino, de modo
    // que la clave foranea compuesta (comuna_id, zona_id) no pueda
    // quedar descuadrada. La ventana horaria es el "cuando lo quiere"
    // del cliente: sin ella, la planificacion de la ruta no sabe a que
    // hora puede pasar y el conductor llega cuando el local esta
    // cerrado, que es el motivo de entrega fallida mas comun.
    await cliente.query(
      `UPDATE ventas
          SET comuna_id      = $2::bigint,
              comuna_destino = $3::text,
              telefono_destino = coalesce($4::text, telefono_destino),
              ventana_desde  = $5::time,
              ventana_hasta  = $6::time,
              observaciones  = coalesce(observaciones, $7::text)
        WHERE id = $1::bigint`,
      [
        ventaId, comuna.id, comuna.nombre,
        v.telefono ?? null,
        v.ventana_desde ?? null,
        v.ventana_hasta ?? null,
        v.folio ? `Folio de origen: ${v.folio}` : null,
      ],
    );

    return ventaId;
  }

  private async detalle(cliente: PoolClient, ventaId: number) {
    const v = await cliente.query(
      `SELECT ve.id, ve.estado, ve.destinatario, ve.direccion_destino,
              ve.fecha_programada, ve.observaciones,
              ve.telefono_destino, ve.ventana_desde, ve.ventana_hasta,
              ve.vendedor_id, ven.nombre AS vendedor, ve.creado_en,
              substring(ve.observaciones from 'Folio de origen: (.*)$') AS folio,
              c.nombre AS cliente, c.rut,
              co.nombre AS comuna, z.nombre AS zona,
              (SELECT coalesce(sum(d.precio_unitario_aplicado * d.cantidad), 0)
                 FROM detalle_ventas d WHERE d.venta_id = ve.id) AS neto
         FROM ventas ve
         JOIN clientes c  ON c.id = ve.cliente_id
         JOIN usuarios ven ON ven.id = ve.vendedor_id
         JOIN zonas z     ON z.id = ve.zona_id
         LEFT JOIN comunas co ON co.id = ve.comuna_id
        WHERE ve.id = $1`,
      [ventaId],
    );
    const lineas = await cliente.query(
      `SELECT id, descripcion, cantidad, largo_cm, ancho_cm, alto_cm,
              peso_kg, precio_unitario_aplicado
         FROM detalle_ventas WHERE venta_id = $1 ORDER BY id`,
      [ventaId],
    );
    const f = v.rows[0];
    return {
      id: Number(f.id),
      estado: f.estado,
      cliente: { nombre: f.cliente, rut: f.rut },
      destinatario: f.destinatario,
      direccion: f.direccion_destino,
      comuna: f.comuna,
      zona: f.zona,
      telefono: f.telefono_destino,
      ventanaDesde: f.ventana_desde,
      ventanaHasta: f.ventana_hasta,
      vendedor: { id: Number(f.vendedor_id), nombre: f.vendedor },
      creadoEn: f.creado_en,
      folio: f.folio,
      fechaDespacho: f.fecha_programada,
      observaciones: f.observaciones,
      neto: Number(f.neto),
      lineas: lineas.rows.map((l: any) => ({
        id: Number(l.id),
        descripcion: l.descripcion,
        cantidad: Number(l.cantidad),
        largoCm: Number(l.largo_cm),
        anchoCm: Number(l.ancho_cm),
        altoCm: Number(l.alto_cm),
        pesoKg: Number(l.peso_kg),
        precioUnitario: Number(l.precio_unitario_aplicado),
      })),
    };
  }

  // -------------------------------------------------------------------
  // POST /api/v2/ventas/carga
  // -------------------------------------------------------------------
  /**
   * La carga masiva.
   *
   * Cada venta va en SU PROPIA transaccion, no todas en una. Con 150
   * ventas, que una fila mal escrita tumbe las otras 149 obliga a
   * corregir y reintentar el archivo entero. Asi entra lo que esta
   * bien, se informa lo que no, y se vuelve a subir solo eso.
   */
  async carga(cuerpo: any, usuarioId: string) {
    const ventas = Array.isArray(cuerpo?.ventas) ? cuerpo.ventas : null;
    if (!ventas || !ventas.length) {
      throw new BadRequestException('Mande "ventas" como un arreglo con al menos una.');
    }

    const bien: any[] = [];
    const mal: any[] = [];

    for (const v of ventas) {
      try {
        // Se devuelve el neto junto con el id: el precio de despacho lo
        // calculo 'registrar_venta' al insertar, y la pantalla de carga
        // tiene que poder mostrar con que quedo cada venta sin volver a
        // consultarlas una por una.
        const r = await this.bd.enTransaccion(async (cliente) => {
          const id = await this.crearUna(cliente, v, usuarioId);
          const n = await cliente.query(
            `SELECT coalesce(sum(precio_unitario_aplicado * cantidad), 0) AS neto,
                    count(*) AS lineas
               FROM detalle_ventas WHERE venta_id = $1`,
            [id],
          );
          return {
            venta_id: id,
            lineas: Number(n.rows[0].lineas),
            neto: Number(n.rows[0].neto),
          };
        }, usuarioId);
        bien.push({ folio: v.folio ?? null, ...r });
      } catch (e: any) {
        mal.push({
          folio: v.folio ?? null,
          motivo: e?.response?.message ?? e?.message ?? 'Error desconocido',
          codigo: e?.response?.codigo ?? null,
        });
      }
    }

    return {
      recibidas: ventas.length,
      creadas: bien.length,
      rechazadas: mal.length,
      neto: bien.reduce((a, v) => a + v.neto, 0),
      ventas: bien,
      errores: mal,
    };
  }

  // -------------------------------------------------------------------
  // GET /api/v2/ventas
  // -------------------------------------------------------------------
  async listar(consulta: Record<string, any>, usuarioId?: string) {
    const condiciones: string[] = [];
    const valores: any[] = [];
    const agregar = (sql: string, valor: any) => {
      valores.push(valor);
      condiciones.push(sql.replace('?', `$${valores.length}`));
    };

    if (consulta.estado) agregar('ve.estado = ?', String(consulta.estado));

    // ?mias=true son las del vendedor que consulta. Se resuelve con el
    // id del token y no con uno que mande el cliente: si no, cualquiera
    // pide las de otro cambiando un numero en la URL.
    if (String(consulta.mias) === 'true' && usuarioId) {
      agregar('ve.vendedor_id = ?::bigint', usuarioId);
    }

    // ?sin_orden=true es la consulta de la pantalla de despacho: que
    // ventas estan esperando que se les genere su orden de transporte.
    if (String(consulta.sin_orden) === 'true') {
      condiciones.push('NOT EXISTS (SELECT 1 FROM guias g WHERE g.venta_id = ve.id)');
    }
    if (consulta.cliente) {
      agregar('c.nombre ILIKE ?', `%${String(consulta.cliente).trim()}%`);
    }

    const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const filas = await this.bd.consultar<any>(
      `SELECT ve.id, ve.estado, ve.destinatario, ve.direccion_destino,
              ve.fecha_programada, c.nombre AS cliente, c.rut,
              ve.vendedor_id, ven.nombre AS vendedor, ve.creado_en,
              substring(ve.observaciones from 'Folio de origen: (.*)$') AS folio,
              coalesce(co.nombre, ve.comuna_destino) AS comuna,
              z.nombre AS zona,
              (SELECT count(*) FROM detalle_ventas d WHERE d.venta_id = ve.id) AS lineas,
              (SELECT coalesce(sum(d.precio_unitario_aplicado * d.cantidad), 0)
                 FROM detalle_ventas d WHERE d.venta_id = ve.id) AS neto,
              (SELECT o.codigo FROM guias g JOIN ordenes o ON o.id = g.orden_id
                WHERE g.venta_id = ve.id ORDER BY o.id LIMIT 1) AS orden
         FROM ventas ve
         JOIN clientes c ON c.id = ve.cliente_id
         JOIN usuarios ven ON ven.id = ve.vendedor_id
         JOIN zonas z    ON z.id = ve.zona_id
         LEFT JOIN comunas co ON co.id = ve.comuna_id
         ${donde}
        ORDER BY ve.id DESC
        LIMIT 500`,
      valores,
    );

    return {
      total: filas.length,
      datos: filas.map((f) => ({
        id: Number(f.id),
        estado: f.estado,
        cliente: f.cliente,
        rut: f.rut,
        destinatario: f.destinatario,
        vendedor: { id: Number(f.vendedor_id), nombre: f.vendedor },
        creadoEn: f.creado_en,
        folio: f.folio,
        direccion: f.direccion_destino,
        comuna: f.comuna,
        zona: f.zona,
        fechaDespacho: f.fecha_programada,
        lineas: Number(f.lineas),
        neto: Number(f.neto),
        orden: f.orden,
      })),
    };
  }

  // -------------------------------------------------------------------
  // POST /api/v2/ordenes
  // -------------------------------------------------------------------
  /**
   * Genera la orden de transporte de una venta.
   *
   * 'generar_orden_venta' exige una posicion por cada linea, con su
   * codigo de barras. Si la peticion no las trae, se arman solas: una
   * posicion por linea, con tantos bultos como cantidad tenga.
   */
  async generarOrden(cuerpo: any, usuarioId: string) {
    const ventaId = Number(cuerpo?.venta_id);
    if (!ventaId) {
      throw new BadRequestException('Falta "venta_id".');
    }

    return this.bd.enTransaccion(async (cliente) => {
      const lineas = await cliente.query(
        `SELECT id, cantidad FROM detalle_ventas
          WHERE venta_id = $1 ORDER BY id`,
        [ventaId],
      );
      if (!lineas.rows.length) {
        throw new NotFoundException(
          conCodigo(404, 'Not Found',
            'Esa venta no existe o no tiene líneas.', CODIGOS.VENTA_NO_EXISTE),
        );
      }

      const dadas: any[] = Array.isArray(cuerpo?.posiciones) ? cuerpo.posiciones : [];
      const posiciones = lineas.rows.map((l: any, i: number) => {
        const dada = dadas.find((p) => Number(p.detalle_id) === Number(l.id));
        return {
          detalle_id: Number(l.id),
          cantidad_bultos: Number(dada?.cantidad_bultos ?? l.cantidad ?? 1),
          codigo_barras: String(
            dada?.codigo_barras ?? this.ean13(ventaId * 1000 + i),
          ),
        };
      });

      const codigo = String(cuerpo?.codigo ?? '').trim() || `OT-${ventaId}`;

      try {
        const r = await cliente.query(
          `SELECT generar_orden_venta($1::bigint, $2::bigint, $3::text,
                                      $4::jsonb) AS id`,
          [ventaId, usuarioId, codigo, JSON.stringify(posiciones)],
        );
        const ordenId = Number(r.rows[0].id);
        const orden = await cliente.query(
          `SELECT o.id, o.codigo, o.estado,
                  (SELECT count(*) FROM posiciones p WHERE p.orden_id = o.id) AS posiciones,
                  (SELECT g.numero FROM guias g WHERE g.orden_id = o.id LIMIT 1) AS guia
             FROM ordenes o WHERE o.id = $1`,
          [ordenId],
        );
        const f = orden.rows[0];
        // Los codigos de barra se devuelven porque son el insumo de las
        // etiquetas: si la API los genera y no los informa, bodega no
        // tiene que escanear y la orden queda inutilizable.
        const etiquetas = await cliente.query(
          `SELECT p.id, p.codigo_barras, d.descripcion
             FROM posiciones p
             JOIN detalle_ventas d ON d.id = p.detalle_venta_id
            WHERE p.orden_id = $1 ORDER BY p.id`,
          [ordenId],
        );
        return {
          id: Number(f.id),
          codigo: f.codigo,
          estado: f.estado,
          guia: f.guia,
          posiciones: Number(f.posiciones),
          venta_id: ventaId,
          codigos: etiquetas.rows.map((p: any) => ({
            posicion_id: Number(p.id),
            descripcion: p.descripcion,
            codigo_barras: p.codigo_barras,
          })),
        };
      } catch (e: any) {
        throw this.traducir(e);
      }
    }, usuarioId);
  }

  /**
   * Los mensajes de las funciones de la base son texto plano. Se
   * convierten a codigos estables para que el cliente ramifique por
   * codigo y no por la redaccion.
   */
  private traducir(e: any) {
    const texto = String(e?.message ?? '');
    const dice = (t: string) => texto.toLowerCase().includes(t);

    if (dice('sin permiso')) {
      // Fue ConflictException: respondia 409 con un cuerpo que decia
      // 403. El cliente ramifica por el estado HTTP antes que por el
      // cuerpo, asi que un permiso faltante parecia un conflicto.
      return errorConCodigo(403, 'Forbidden', texto, CODIGOS.SIN_PERMISO);
    }
    if (dice('no existe tarifa')) {
      return new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity',
          'No hay tarifa vigente para esa zona y ese tamaño de bulto. ' +
            'Revise el catálogo de tarifas.',
          CODIGOS.SIN_TARIFA));
    }
    if (dice('no existe tramo')) {
      return new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity',
          'Ese bulto excede todos los tramos configurados: no se puede cotizar.',
          CODIGOS.SIN_TRAMO));
    }
    if (dice('ya tiene una orden')) {
      return new ConflictException(
        conCodigo(409, 'Conflict', texto, CODIGOS.VENTA_YA_TIENE_ORDEN));
    }
    if (dice('cliente inexistente')) {
      return new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity', texto, CODIGOS.CLIENTE_NO_EXISTE));
    }
    if (dice('venta inexistente') || dice('venta anulada')) {
      return new NotFoundException(
        conCodigo(404, 'Not Found', texto, CODIGOS.VENTA_NO_EXISTE));
    }
    if (dice('codigo') && dice('repetido')) {
      return new ConflictException(
        conCodigo(409, 'Conflict', texto, CODIGOS.CODIGO_REPETIDO));
    }
    if (texto.includes('ordenes_codigo_key')) {
      return new ConflictException(
        conCodigo(409, 'Conflict',
          'Ya existe una orden con ese código.', CODIGOS.CODIGO_REPETIDO));
    }
    if (dice('obligatori') || dice('inválid') || dice('invalid')) {
      return new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity', texto, CODIGOS.DATOS_INVALIDOS));
    }
    return e;
  }
}
