import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { calcularAvance } from './avance';
import { CODIGOS, conCodigo, errorConCodigo } from '../comun/codigos-error';
import { Vehiculos2Service } from '../vehiculos2/vehiculos2.service';
import {
  cabePorDimensiones,
  cm,
  kg,
  m3,
  ocupacion,
  pesoDe,
  volumenDe,
  type Capacidad,
  type Pieza,
} from './capacidad';

/** Tipos de incidencia que excluyen una posición de la carga. */
export const TIPOS_INCIDENCIA = ['sin_stock', 'danada'] as const;
export type TipoIncidencia = (typeof TIPOS_INCIDENCIA)[number];

/**
 * Operaciones de carga en bodega.
 *
 * ---------------------------------------------------------------------
 * LO QUE IMPONE LA BASE, Y POR QUE IMPORTA EL ORDEN
 * ---------------------------------------------------------------------
 * Tres disparadores gobiernan estas escrituras:
 *
 *   vn_posicion_protegida       BEFORE UPDATE ON posiciones
 *     Rechaza el UPDATE si la posición YA TIENE algún evento, o si la
 *     orden no está en 'en_bodega'.
 *
 *   vn_evento_inmutable         BEFORE UPDATE/DELETE ON eventos_carga
 *     Un evento no se edita ni se borra, nunca.
 *
 *   vn_validar_*_bodega         AFTER, DEFERRABLE INITIALLY DEFERRED
 *     Al confirmar la transacción: toda posición marcada necesita un
 *     evento de su mismo tipo, y el estado de la orden tiene que
 *     cuadrar con el conteo de sus posiciones.
 *
 * De ahí sale la regla que se repite en cada método de este archivo:
 * **primero el UPDATE de la posición, después el INSERT del evento.**
 * Al revés, el evento ya existe cuando corre el UPDATE y la base lo
 * rechaza con «Posición procesada o de orden confirmada».
 *
 * ---------------------------------------------------------------------
 * UNA MARCA SE CORRIGE, NO SE BORRA
 * ---------------------------------------------------------------------
 * La posición queda congelada apenas tiene un evento, y el evento no se
 * puede borrar nunca. Lo que sí se puede, desde la petición 26, es
 * devolverla a 'pendiente' con 'revertir_posicion': esa función agrega
 * un evento 'revertida' con la nota de quien corrige y deja los eventos
 * anteriores donde estaban.
 *
 * Esa es la diferencia que importa: el historial de la orden sigue
 * mostrando el escaneo equivocado y, debajo, por qué se deshizo. Un
 * borrado dejaría la carga cuadrada y la historia muda.
 *
 * Solo mientras la orden está en bodega. Después de confirmada, la base
 * la rechaza.
 */
@Injectable()
export class BodegaService {
  private readonly log = new Logger('Bodega');

  constructor(
    private readonly bd: BaseDatosService,
    private readonly vehiculos: Vehiculos2Service,
  ) {}

  // ------------------------------------------------------------------

  /**
   * POST /api/v2/ordenes/:id/escanear
   *
   * El bodeguero pasa el lector por el código y la posición queda
   * cargada. Es la operación que más se repite en el día, así que los
   * mensajes de error son específicos: el bodeguero está de pie frente
   * al camión y necesita saber qué hacer, no que algo falló.
   */
  async escanear(idOrden: string, codigoBarras: string, usuarioId: string,
                 esAdministrador = false) {
    const codigo = String(codigoBarras ?? '').trim();
    if (!codigo) {
      throw new UnprocessableEntityException('Falta el código de barras');
    }

    const orden = await this.exigirOrdenEnBodega(idOrden);
    this.exigirAsignada(orden, usuarioId, esAdministrador);
    this.exigirVehiculoElegido(orden);

    const posicion = await this.bd.consultarUna<{
      id: string;
      estado: string;
      descripcion: string;
      cantidad_bultos: number;
      largo_cm: string; ancho_cm: string; alto_cm: string;
      peso_kg: string; cantidad: number;
    }>(
      `SELECT p.id, p.estado, p.cantidad_bultos, d.descripcion,
              d.largo_cm, d.ancho_cm, d.alto_cm, d.peso_kg, d.cantidad
         FROM posiciones p
         JOIN detalle_ventas d ON d.id = p.detalle_venta_id
        WHERE p.orden_id = $1 AND p.codigo_barras = $2`,
      [orden.id, codigo],
    );

    if (!posicion) {
      // El código puede ser de otra orden: decirlo evita que el
      // bodeguero crea que el producto no existe y lo deje de lado.
      const otra = await this.bd.consultarUna<{ codigo: string }>(
        `SELECT o.codigo
           FROM posiciones p JOIN ordenes o ON o.id = p.orden_id
          WHERE p.codigo_barras = $1
          ORDER BY o.creada_en DESC LIMIT 1`,
        [codigo],
      );
      throw new NotFoundException(
        otra
          ? conCodigo(
              404, 'Not Found',
              `Ese código pertenece a la orden ${otra.codigo}, no a esta`,
              CODIGOS.CODIGO_OTRA_ORDEN,
            )
          : conCodigo(
              404, 'Not Found',
              'Ese código de barras no está en ninguna orden',
              CODIGOS.CODIGO_DESCONOCIDO,
            ),
      );
    }

    if (posicion.estado === 'cargada') {
      // Este 409 SÍ lleva el avance. Que un código salga repetido suele
      // significar que otra persona está cargando la misma orden, así
      // que la pantalla conviene que se refresque: lo que el bodeguero
      // ve puede estar desactualizado.
      const avance = await this.resumen(orden.id, {}, {
        ...this.capacidadDe(orden), patente: orden.patente,
      });
      throw new ConflictException({
        ...conCodigo(
          409, 'Conflict',
          `${posicion.descripcion} ya estaba cargada en esta orden`,
          CODIGOS.POSICION_YA_CARGADA,
        ),
        ...avance,
      });
    }
    if (posicion.estado !== 'pendiente') {
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          `${posicion.descripcion} está marcada como ${this.enPalabras(posicion.estado)} ` +
            'y no se puede cambiar. Corríjalo desde la administración.',
          CODIGOS.POSICION_YA_MARCADA,
        ),
      );
    }

    // ----------------------------------------------------------------
    // Las tres preguntas de capacidad, antes de escribir nada
    // ----------------------------------------------------------------
    const capacidad = this.capacidadDe(orden);
    const pieza = this.aPieza(posicion);

    // 1. ¿Entra ESTA pieza por el furgón? Se pregunta primero porque es
    //    la única de las tres que no depende de lo que ya se cargó: si
    //    no entra, no va a entrar nunca en este camión, por mucho que
    //    se vacíe. Vaciar el camión no la hace más corta.
    if (cabePorDimensiones(pieza, capacidad) === false) {
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          `${pieza.descripcion} mide ${cm(pieza)} y no entra en ` +
            `${orden.patente} (${capacidad.largoCm}×${capacidad.anchoCm}×` +
            `${capacidad.altoCm} cm). Necesita otro vehículo.`,
          CODIGOS.NO_CABE_EN_VEHICULO,
        ),
      );
    }

    // 2 y 3. Peso y volumen acumulados. Acá sí importa lo ya cargado:
    //    la pieza cabe, pero puede que ya no quepa MÁS.
    const yaCargadas = await this.piezasCargadas(orden.id);
    const actual = ocupacion(yaCargadas, capacidad);

    if (capacidad.capacidadKg != null) {
      const total = actual.pesoKg + pesoDe(pieza);
      if (total > capacidad.capacidadKg) {
        throw new ConflictException(
          conCodigo(
            409, 'Conflict',
            `${pieza.descripcion} pesa ${kg(pesoDe(pieza))} y ${orden.patente} ` +
              `ya lleva ${kg(actual.pesoKg)} de ${kg(capacidad.capacidadKg)}. ` +
              'Déjela para otro viaje y cierre la carga como parcial.',
            CODIGOS.SUPERA_PESO,
          ),
        );
      }
    }

    if (capacidad.capacidadM3 != null) {
      const total = actual.volumenM3 + volumenDe(pieza);
      if (total > capacidad.capacidadM3) {
        throw new ConflictException(
          conCodigo(
            409, 'Conflict',
            `${pieza.descripcion} ocupa ${m3(volumenDe(pieza))} y ` +
              `${orden.patente} ya lleva ${m3(actual.volumenM3)} de ` +
              `${m3(capacidad.capacidadM3)}. Déjela para otro viaje y ` +
              'cierre la carga como parcial.',
            CODIGOS.SUPERA_VOLUMEN,
          ),
        );
      }
    }

    await this.bd.enTransaccion(async (cliente) => {
      // 1. La posición PRIMERO: todavía no tiene eventos.
      await cliente.query(
        `UPDATE posiciones
            SET estado = 'cargada', marcada_en = now(), marcada_por = $2
          WHERE id = $1`,
        [posicion.id, usuarioId],
      );
      // 2. El evento después. El disparador diferido comprueba al
      //    cerrar que existe y que su tipo calza con el estado.
      await cliente.query(
        `INSERT INTO eventos_carga (posicion_id, usuario_id, tipo)
         VALUES ($1, $2, 'cargada')`,
        [posicion.id, usuarioId],
      );
      // La identidad va aunque este cambio no toque el estado de la
      // orden: si mañana un disparador audita también las posiciones,
      // ya la tiene. Cuesta una consulta trivial.
    }, usuarioId);

    return this.resumen(orden.id, {
      mensaje: `${posicion.descripcion} cargada (${posicion.cantidad_bultos} bultos)`,
      posicionId: Number(posicion.id),
    }, { ...capacidad, patente: orden.patente });
  }

  // ------------------------------------------------------------------

  /**
   * POST /api/v2/ordenes/:id/posiciones/:posicionId/incidencia
   *
   * Excluye una posición de la carga, con su justificación.
   */
  async incidencia(
    idOrden: string,
    posicionId: string,
    tipo: TipoIncidencia,
    evidenciaUrl: string | undefined,
    observacion: string | undefined,
    usuarioId: string,
    esAdministrador = false,
  ) {
    if (!TIPOS_INCIDENCIA.includes(tipo)) {
      throw new UnprocessableEntityException(
        `El tipo debe ser ${TIPOS_INCIDENCIA.join(' o ')}`,
      );
    }

    const evidencia = String(evidenciaUrl ?? '').trim() || null;

    // La foto es obligatoria solo para 'danada'. La asimetría es
    // deliberada: pedirle una foto a quien simplemente no encontró el
    // producto es pedirle que fotografíe un espacio vacío, y entonces
    // la evidencia deja de significar algo también donde sí importa.
    //
    // La base lo exige igual, dos veces (vn_posicion_danada_foto y
    // eventos_carga_check). Se comprueba acá para dar un mensaje que
    // se entienda en vez de un error de restricción.
    if (tipo === 'danada' && !evidencia) {
      throw new UnprocessableEntityException(
        conCodigo(
          422, 'Unprocessable Entity',
          'Una posición dañada necesita al menos una fotografía',
          CODIGOS.FALTA_EVIDENCIA,
        ),
      );
    }

    const orden = await this.exigirOrdenEnBodega(idOrden);
    this.exigirAsignada(orden, usuarioId, esAdministrador);

    const posicion = await this.bd.consultarUna<{
      id: string;
      estado: string;
      descripcion: string;
    }>(
      `SELECT p.id, p.estado, d.descripcion
         FROM posiciones p
         JOIN detalle_ventas d ON d.id = p.detalle_venta_id
        WHERE p.orden_id = $1 AND p.id::text = $2`,
      [orden.id, String(posicionId)],
    );
    if (!posicion) {
      throw new NotFoundException(
        conCodigo(
          404, 'Not Found',
          `La posición ${posicionId} no pertenece a esta orden`,
          CODIGOS.POSICION_DE_OTRA_ORDEN,
        ),
      );
    }
    if (posicion.estado !== 'pendiente') {
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          `${posicion.descripcion} ya está marcada como ${this.enPalabras(posicion.estado)}`,
          CODIGOS.POSICION_YA_MARCADA,
        ),
      );
    }

    await this.bd.enTransaccion(async (cliente) => {
      await cliente.query(
        `UPDATE posiciones
            SET estado = $3, foto_url = $4, observaciones = $5,
                marcada_en = now(), marcada_por = $2
          WHERE id = $1`,
        [posicion.id, usuarioId, tipo, evidencia, observacion ?? null],
      );
      await cliente.query(
        `INSERT INTO eventos_carga
             (posicion_id, usuario_id, tipo, evidencia_url, observacion)
         VALUES ($1, $2, $3, $4, $5)`,
        [posicion.id, usuarioId, tipo, evidencia, observacion ?? null],
      );
    }, usuarioId);

    return this.resumen(orden.id, {
      mensaje: `${posicion.descripcion} marcada como ${this.enPalabras(tipo)}`,
      posicionId: Number(posicion.id),
    }, orden.vehiculo_carga_id
         ? { ...this.capacidadDe(orden), patente: orden.patente }
         : undefined);
  }

  // ------------------------------------------------------------------
  // POST /api/v2/ordenes/:id/posiciones/:posicionId/revertir
  // ------------------------------------------------------------------
  /**
   * Devuelve a 'pendiente' una posición marcada por error.
   *
   * Todo el trabajo lo hace 'revertir_posicion': inserta el evento
   * 'revertida' y recién después cambia el estado. Ese orden importa
   * —al revés, el disparador de la base rechaza el UPDATE—, así que
   * acá no se escribe ninguna de las dos cosas a mano.
   */
  async revertir(
    idOrden: string,
    posicionId: string,
    nota: string | undefined,
    usuarioId: string,
    esAdministrador = false,
  ) {
    const texto = String(nota ?? '').trim();
    if (!texto) {
      throw new UnprocessableEntityException(
        conCodigo(
          422, 'Unprocessable Entity',
          'La corrección necesita una nota',
          CODIGOS.FALTA_NOTA,
        ),
      );
    }

    const orden = await this.exigirOrdenEnBodega(idOrden);
    this.exigirAsignada(orden, usuarioId, esAdministrador);

    const posicion = await this.bd.consultarUna<{
      id: string;
      estado: string;
      descripcion: string;
    }>(
      `SELECT p.id, p.estado, d.descripcion
         FROM posiciones p
         JOIN detalle_ventas d ON d.id = p.detalle_venta_id
        WHERE p.orden_id = $1 AND p.id::text = $2`,
      [orden.id, String(posicionId)],
    );
    if (!posicion) {
      throw new NotFoundException(
        conCodigo(
          404, 'Not Found',
          `La posición ${posicionId} no pertenece a esta orden`,
          CODIGOS.POSICION_DE_OTRA_ORDEN,
        ),
      );
    }
    if (posicion.estado === 'pendiente') {
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          `${posicion.descripcion} ya está pendiente`,
          CODIGOS.POSICION_NO_MARCADA,
        ),
      );
    }

    const marcaAnterior = this.enPalabras(posicion.estado);

    try {
      await this.bd.enTransaccion(
        (cliente) =>
          cliente.query(
            'SELECT revertir_posicion($1::bigint, $2::bigint, $3::text)',
            [posicion.id, Number(usuarioId), texto],
          ),
        usuarioId,
      );
    } catch (e: any) {
      throw this.traducirReversion(e);
    }

    this.log.log(
      `Posición ${posicion.id} (${marcaAnterior}) revertida a pendiente ` +
        `por ${usuarioId}: ${texto}`,
    );

    return this.resumen(orden.id, {
      mensaje: `${posicion.descripcion} vuelve a pendiente`,
      posicionId: Number(posicion.id),
    }, orden.vehiculo_carga_id
         ? { ...this.capacidadDe(orden), patente: orden.patente }
         : undefined);
  }

  /**
   * Los mensajes de 'revertir_posicion', a códigos estables.
   *
   * Sin esto, una negativa de la base sale como 500 y el bodeguero ve
   * «Internal server error» cuando lo que pasó es que la orden ya se
   * confirmó o que su cuenta no puede corregir.
   */
  private traducirReversion(e: any) {
    const texto = String(e?.message ?? '');
    const dice = (t: string) => texto.toLowerCase().includes(t);

    if (dice('sin permiso') || dice('permission denied')) {
      return errorConCodigo(403, 'Forbidden',
        'Su cuenta no puede corregir la carga de esta orden.',
        CODIGOS.SIN_PERMISO);
    }
    if (dice('necesita una nota')) {
      return errorConCodigo(422, 'Unprocessable Entity',
        'La corrección necesita una nota', CODIGOS.FALTA_NOTA);
    }
    if (dice('ya está pendiente') || dice('ya esta pendiente')) {
      return errorConCodigo(409, 'Conflict', texto,
        CODIGOS.POSICION_NO_MARCADA);
    }
    if (dice('no admite carga') || dice('confirmada')) {
      return errorConCodigo(409, 'Conflict',
        'La orden ya no admite carga: su posición no se puede corregir.',
        CODIGOS.ORDEN_CERRADA);
    }
    return e;
  }

  // ------------------------------------------------------------------

  /**
   * POST /api/v2/ordenes/:id/confirmar
   *
   * Cierra la carga. El tipo —completa o parcial— no se envía: se
   * deduce del estado de las posiciones.
   *
   * Dejarlo como parámetro permitiría pedir "completa" sobre una orden
   * a medias. La base lo rechazaría igual, pero con un error de
   * restricción en vez de una respuesta útil; y más importante: lo que
   * decide si la carga fue completa son los bultos que subieron al
   * camión, no lo que alguien apretó en la pantalla.
   *
   * Lo que SÍ recibe es el vehículo. El bodeguero es la única persona
   * que sabe en qué camión subieron los bultos: cuando se pierde uno,
   * la patente planificada en la ruta no sirve de nada si la carga se
   * pasó a otro camión a última hora.
   */
  async confirmar(idOrden: string, usuarioId: string, vehiculoId?: any,
                  esAdministrador = false) {
    const orden = await this.exigirOrdenEnBodega(idOrden);
    this.exigirAsignada(orden, usuarioId, esAdministrador);

    // El vehículo ya se eligió al empezar. Si el cierre trae uno
    // distinto, se cambia acá —con las mismas comprobaciones— porque
    // el caso real es darse cuenta al final de que se usó otro camión.
    if (vehiculoId !== undefined && vehiculoId !== null &&
        String(vehiculoId).trim() !== '' &&
        String(vehiculoId) !== String(orden.vehiculo_carga_id ?? '')) {
      await this.elegirVehiculo(idOrden, vehiculoId, usuarioId, esAdministrador);
      return this.confirmar(idOrden, usuarioId, undefined, esAdministrador);
    }

    this.exigirVehiculoElegido(orden);


    const c = await this.bd.consultarUna<{
      total: number; cargadas: number; pendientes: number; excluidas: number;
    }>(
      `SELECT count(*)                                          AS total,
              count(*) FILTER (WHERE estado = 'cargada')        AS cargadas,
              count(*) FILTER (WHERE estado = 'pendiente')      AS pendientes,
              count(*) FILTER (WHERE estado IN ('sin_stock','danada')) AS excluidas
         FROM posiciones WHERE orden_id = $1`,
      [orden.id],
    );
    const total = Number(c?.total ?? 0);
    const cargadas = Number(c?.cargadas ?? 0);
    const pendientes = Number(c?.pendientes ?? 0);

    if (total === 0) {
      throw new UnprocessableEntityException(
        conCodigo(
          422, 'Unprocessable Entity',
          'La orden no tiene posiciones: no hay nada que confirmar',
          CODIGOS.SIN_POSICIONES,
        ),
      );
    }

    // Pendientes = nadie las miró. Es la diferencia entre cerrar una
    // carga y abandonarla, así que el mensaje nombra cuáles faltan.
    if (pendientes > 0) {
      const faltan = await this.bd.consultar<{ descripcion: string }>(
        `SELECT d.descripcion
           FROM posiciones p JOIN detalle_ventas d ON d.id = p.detalle_venta_id
          WHERE p.orden_id = $1 AND p.estado = 'pendiente'
          ORDER BY d.descripcion LIMIT 5`,
        [orden.id],
      );
      const lista = faltan.map((f) => f.descripcion).join(', ');
      throw new UnprocessableEntityException(
        conCodigo(
          422, 'Unprocessable Entity',
          // Singular y plural. «Quedan 1 posiciones» es de las cosas
          // que hacen que un mensaje se lea como de máquina, y este lo
          // ve el bodeguero cada vez que intenta cerrar antes de
          // terminar.
          pendientes === 1
            ? `Queda 1 posición sin revisar (${lista}). Márquela como ` +
              'cargada, sin stock o dañada antes de cerrar.'
            : `Quedan ${pendientes} posiciones sin revisar (${lista}` +
              `${pendientes > 5 ? ', …' : ''}). Márquelas como cargadas, ` +
              'sin stock o dañadas antes de cerrar.',
          CODIGOS.POSICIONES_PENDIENTES,
        ),
      );
    }

    // Sin una sola cargada, la base no admite ningún estado de cierre:
    // 'carga_confirmada' exige todas cargadas y 'carga_parcial' exige
    // al menos una. Hoy ese caso no se puede representar.
    if (cargadas === 0) {
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          'No se cargó ninguna posición. El sistema todavía no tiene un ' +
            'estado para ese caso: la orden queda en bodega o se cancela ' +
            'desde la administración.',
          CODIGOS.NINGUNA_CARGADA,
        ),
      );
    }

    // El vehículo ya está elegido y validado desde que empezó la carga:
    // acá solo se confirma que sigue operativo. Pudo pasar a
    // mantenimiento mientras se cargaba, y cerrar una orden contra un
    // camión que acaba de salir de servicio es exactamente el dato
    // falso que este campo existe para evitar.
    const vehiculo = await this.vehiculos.exigirDisponible(orden.vehiculo_carga_id);
    const capacidad = this.capacidadDe(orden);

    const estado = cargadas === total ? 'carga_confirmada' : 'carga_parcial';

    // El vehículo va en el MISMO UPDATE que el estado, no en uno
    // aparte. La restricción vn_orden_cerrada_con_vehiculo exige que
    // una orden cerrada tenga vehículo: en dos UPDATE, el primero
    // dejaría la orden cerrada y sin patente, y la base lo rechazaría
    // antes de llegar al segundo.
    // Va en una transacción aunque sea un solo UPDATE, y no es por el
    // UPDATE: es para poder declarar quién está escribiendo. El
    // disparador vn_auditar_estado anota este cambio en orden_estados y
    // lee la identidad de una variable de sesión que solo existe dentro
    // de la transacción. Sin esto el historial queda con el autor en
    // NULL —comprobado— y un historial sin autor no sirve para lo único
    // que se le pide.
    await this.bd.enTransaccion(
      (cliente) =>
        cliente.query(
          `UPDATE ordenes
              SET estado = $2,
                  carga_confirmada_en = now(),
                  carga_confirmada_por = $3,
                  vehiculo_carga_id = $4
            WHERE id = $1`,
          [orden.id, estado, usuarioId, vehiculo.id],
        ),
      usuarioId,
    );

    this.log.log(
      `Orden ${orden.codigo} cerrada como ${estado} en ${vehiculo.patente} ` +
        `por ${usuarioId}`,
    );

    return this.resumen(orden.id, {
      mensaje:
        estado === 'carga_confirmada'
          ? `Carga completa confirmada en ${vehiculo.patente}`
          : `Carga parcial confirmada en ${vehiculo.patente}: ` +
            `${cargadas} de ${total} cargadas`,
      estado,
      vehiculo: { id: Number(vehiculo.id), patente: vehiculo.patente },
      /** Una carga parcial deja posiciones que la reposición recupera. */
      requiereReposicion: estado === 'carga_parcial',
    }, { ...capacidad, patente: vehiculo.patente });
  }

  // ------------------------------------------------------------------

  /**
   * Busca la orden y comprueba que todavía se pueda trabajar en ella.
   *
   * Se adelanta al disparador vn_posicion_protegida, que rechaza
   * cualquier cambio cuando la orden salió de 'en_bodega'. Sin esto, el
   * bodeguero vería «Posición procesada o de orden confirmada», que no
   * le dice cuál de las dos cosas pasó.
   */
  private async exigirOrdenEnBodega(idOCodigo: string) {
    const orden = await this.bd.consultarUna<{
      id: string; codigo: string; estado: string;
      asignada_a: string | null; asignado_nombre: string | null;
      vehiculo_carga_id: string | null;
      patente: string | null;
      capacidad_kg: string | null; capacidad_m3: string | null;
      largo_util_cm: string | null; ancho_util_cm: string | null;
      alto_util_cm: string | null;
    }>(
      `SELECT o.id, o.codigo, o.estado, o.asignada_a, o.vehiculo_carga_id,
              a.nombre AS asignado_nombre,
              v.patente, v.capacidad_kg, v.capacidad_m3,
              v.largo_util_cm, v.ancho_util_cm, v.alto_util_cm
         FROM ordenes o
         LEFT JOIN usuarios  a ON a.id = o.asignada_a
         LEFT JOIN vehiculos v ON v.id = o.vehiculo_carga_id
        WHERE o.id::text = $1 OR upper(o.codigo) = upper($1)`,
      [String(idOCodigo)],
    );
    if (!orden) {
      throw new NotFoundException(
        conCodigo(
          404, 'Not Found',
          `No existe la orden ${idOCodigo}`,
          CODIGOS.ORDEN_NO_EXISTE,
        ),
      );
    }

    if (orden.estado !== 'en_bodega') {
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          `La orden ${orden.codigo} ya está ${this.enPalabras(orden.estado)} ` +
            'y no admite más cambios en bodega',
          CODIGOS.ORDEN_CERRADA,
        ),
      );
    }
    return orden;
  }

  // ------------------------------------------------------------------
  // Asignación y vehículo
  // ------------------------------------------------------------------

  /**
   * El candado: solo el bodeguero asignado carga esta orden.
   *
   * La excepción es el administrador, y no es un privilegio decorativo:
   * si el asignado se enferma, alguien tiene que poder reasignar o
   * terminar la carga. Sin esa salida, el candado deja la bodega
   * detenida esperando a una persona.
   *
   * Una orden SIN asignar tampoco se puede cargar. Podría parecer más
   * cómodo dejar que cualquiera la tome, pero entonces el candado no
   * sirve de nada: bastaría con no asignar para saltárselo.
   */
  private exigirAsignada(
    orden: { codigo: string; asignada_a: string | null; asignado_nombre: string | null },
    usuarioId: string,
    esAdministrador: boolean,
  ) {
    if (esAdministrador) return;

    if (!orden.asignada_a) {
      throw new ForbiddenException(
        conCodigo(
          403, 'Forbidden',
          `La orden ${orden.codigo} no está asignada a nadie. ` +
            'Pida que se la asignen antes de cargarla.',
          CODIGOS.ORDEN_SIN_ASIGNAR,
        ),
      );
    }

    if (String(orden.asignada_a) !== String(usuarioId)) {
      throw new ForbiddenException(
        conCodigo(
          403, 'Forbidden',
          `La orden ${orden.codigo} está asignada a ${orden.asignado_nombre}.`,
          CODIGOS.ORDEN_DE_OTRO,
        ),
      );
    }
  }

  /** La capacidad del vehículo elegido, tal como la ve el módulo de cálculo. */
  private capacidadDe(orden: any): Capacidad {
    const n = (v: any) => (v === null || v === undefined ? null : Number(v));
    return {
      capacidadKg: n(orden.capacidad_kg),
      capacidadM3: n(orden.capacidad_m3),
      largoCm: n(orden.largo_util_cm),
      anchoCm: n(orden.ancho_util_cm),
      altoCm: n(orden.alto_util_cm),
    };
  }

  /**
   * Antes de escanear hay que saber en qué camión se está cargando.
   *
   * Exigirlo acá y no al cerrar es la decisión que hace que todo lo
   * demás funcione: si el camión se eligiera al final, la comprobación
   * de capacidad llegaría cuando el camión ya está lleno, y lo ya
   * escaneado no se puede deshacer porque su evento es inmutable.
   */
  private exigirVehiculoElegido(orden: { codigo: string; vehiculo_carga_id: string | null }) {
    if (!orden.vehiculo_carga_id) {
      throw new UnprocessableEntityException(
        conCodigo(
          422, 'Unprocessable Entity',
          'Elija el vehículo antes de empezar a cargar',
          CODIGOS.ORDEN_SIN_VEHICULO,
        ),
      );
    }
  }

  /** Las piezas ya cargadas de la orden, para sumar peso y volumen. */
  private async piezasCargadas(ordenId: string): Promise<Pieza[]> {
    const filas = await this.bd.consultar<any>(
      `SELECT d.descripcion, d.largo_cm, d.ancho_cm, d.alto_cm,
              d.peso_kg, d.cantidad
         FROM posiciones p
         JOIN detalle_ventas d ON d.id = p.detalle_venta_id
        WHERE p.orden_id = $1 AND p.estado = 'cargada'`,
      [ordenId],
    );
    return filas.map(this.aPieza);
  }

  private aPieza(f: any): Pieza {
    return {
      descripcion: f.descripcion,
      largoCm: Number(f.largo_cm),
      anchoCm: Number(f.ancho_cm),
      altoCm: Number(f.alto_cm),
      pesoKg: Number(f.peso_kg),
      cantidad: Number(f.cantidad),
    };
  }

  /**
   * POST /api/v2/ordenes/:id/vehiculo
   *
   * Elegir o cambiar el camión, mientras la orden siga en bodega.
   *
   * Se puede cambiar con posiciones ya cargadas, y a propósito: el
   * caso real es descubrir a mitad de carga que el camión quedó chico.
   * Lo que no se permite es cambiar a uno donde lo ya cargado no entre,
   * porque eso dejaría la orden en un estado que la realidad no admite.
   */
  async elegirVehiculo(idOrden: string, vehiculoId: any, usuarioId: string,
                       esAdministrador = false) {
    const orden = await this.exigirOrdenEnBodega(idOrden);
    this.exigirAsignada(orden, usuarioId, esAdministrador);

    const vacio =
      vehiculoId === undefined || vehiculoId === null ||
      String(vehiculoId).trim() === '';
    if (vacio) {
      throw new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity',
          'Falta indicar el vehículo', CODIGOS.FALTA_VEHICULO),
      );
    }

    const vehiculo = await this.vehiculos.exigirDisponible(vehiculoId);
    const capacidad = await this.vehiculos.capacidadDe(vehiculo.id);
    const cargadas = await this.piezasCargadas(orden.id);

    // Lo ya cargado tiene que caber en el camión nuevo. Si no, se
    // rechaza el cambio: es preferible a aceptar el cambio y dejar la
    // orden excedida desde el primer momento.
    const ocup = ocupacion(cargadas, capacidad);
    if (ocup.excedido) {
      throw new ConflictException(
        conCodigo(409, 'Conflict',
          `Lo ya cargado (${kg(ocup.pesoKg)}, ${m3(ocup.volumenM3)}) no cabe ` +
            `en ${vehiculo.patente}. Elija un vehículo de mayor capacidad.`,
          ocup.capacidadKg != null && ocup.pesoKg > ocup.capacidadKg
            ? CODIGOS.SUPERA_PESO
            : CODIGOS.SUPERA_VOLUMEN),
      );
    }
    const noCabe = cargadas.find((p) => cabePorDimensiones(p, capacidad) === false);
    if (noCabe) {
      throw new ConflictException(
        conCodigo(409, 'Conflict',
          `${noCabe.descripcion} (${cm(noCabe)}) ya está cargada y no entra ` +
            `en ${vehiculo.patente}.`,
          CODIGOS.NO_CABE_EN_VEHICULO),
      );
    }

    await this.bd.enTransaccion(
      (cliente) =>
        cliente.query('UPDATE ordenes SET vehiculo_carga_id = $2 WHERE id = $1',
          [orden.id, vehiculo.id]),
      usuarioId,
    );

    this.log.log(`Orden ${orden.codigo} se carga en ${vehiculo.patente}`);

    return this.resumen(orden.id, {
      mensaje: `Cargando en ${vehiculo.patente}`,
      vehiculo: { id: Number(vehiculo.id), patente: vehiculo.patente },
    }, { ...capacidad, patente: vehiculo.patente });
  }

  /**
   * GET /api/v2/ordenes/:id/capacidad
   *
   * La ocupación de TODO el camión elegido para la orden, no solo de
   * esta orden: un camión lleva varias, y lo que importa en el andén es
   * cuánto le queda al vehículo. Suma lo cargado de las órdenes que
   * comparten el vehículo y todavía no salen (en bodega o con la carga
   * cerrada). Las que ya están en ruta o cerradas no cuentan: ese viaje
   * ya salió.
   *
   * Solo lectura: no exige que la orden siga en bodega ni el candado de
   * asignación. Sin vehículo elegido responde 422 ORDEN_SIN_VEHICULO.
   */
  async capacidadOrden(idOCodigo: string) {
    const orden = await this.bd.consultarUna<{
      id: string; codigo: string; vehiculo_carga_id: string | null;
    }>(
      `SELECT id, codigo, vehiculo_carga_id FROM ordenes
        WHERE id::text = $1 OR upper(codigo) = upper($1)`,
      [String(idOCodigo)],
    );
    if (!orden) {
      throw new NotFoundException(
        conCodigo(404, 'Not Found', `No existe la orden ${idOCodigo}`,
          CODIGOS.ORDEN_NO_EXISTE),
      );
    }
    this.exigirVehiculoElegido(orden);

    const vehiculoId = orden.vehiculo_carga_id as string;
    const v = await this.bd.consultarUna<{ patente: string }>(
      'SELECT patente FROM vehiculos WHERE id = $1', [vehiculoId],
    );
    const capacidad = await this.vehiculos.capacidadDe(vehiculoId);

    const A_BORDO = ['en_bodega', 'carga_confirmada', 'carga_parcial'];
    const ordenes = await this.bd.consultar<{ codigo: string }>(
      `SELECT codigo FROM ordenes
        WHERE vehiculo_carga_id = $1 AND estado = ANY($2::text[])
        ORDER BY codigo`,
      [vehiculoId, A_BORDO],
    );
    const piezas = (await this.bd.consultar<any>(
      `SELECT d.descripcion, d.largo_cm, d.ancho_cm, d.alto_cm,
              d.peso_kg, d.cantidad
         FROM posiciones p
         JOIN detalle_ventas d ON d.id = p.detalle_venta_id
         JOIN ordenes o        ON o.id = p.orden_id
        WHERE o.vehiculo_carga_id = $1
          AND o.estado = ANY($2::text[])
          AND p.estado = 'cargada'`,
      [vehiculoId, A_BORDO],
    )).map(this.aPieza);

    const ocup = ocupacion(piezas, capacidad);
    const libre = (cap: number | null, usado: number) =>
      cap == null ? null : Math.round((cap - usado) * 100) / 100;

    return {
      vehiculo_id: Number(vehiculoId),
      patente: v?.patente ?? null,
      ...ocup,
      // null cuando falta la capacidad: «no se sabe», no «0 libres».
      pesoDisponibleKg: libre(ocup.capacidadKg, ocup.pesoKg),
      volumenDisponibleM3: libre(ocup.capacidadM3, ocup.volumenM3),
      ordenesABordo: ordenes.length,
      codigosOrdenes: ordenes.length ? ordenes.map((o) => o.codigo).join(', ') : null,
    };
  }

  /** El avance después de la operación, para refrescar la pantalla. */
  private async resumen(
    ordenId: string,
    extra: Record<string, any>,
    capacidad?: Capacidad & { patente?: string | null },
  ) {
    const av = await this.bd.consultarUna(
      `SELECT v.posiciones, v.cargadas, v.pendientes, v.excluidas,
              v.bultos, v.bultos_cargados,
              (SELECT count(*) FROM posiciones px
                WHERE px.orden_id = $1 AND px.estado = 'sin_stock') AS sin_stock,
              (SELECT count(*) FROM posiciones px
                WHERE px.orden_id = $1 AND px.estado = 'danada')    AS danadas
         FROM v_avance_bodega v WHERE v.orden_id = $1`,
      [ordenId],
    );
    const posiciones = Number(av?.posiciones ?? 0);
    const cargadas = Number(av?.cargadas ?? 0);

    // La ocupación del camión viaja con CADA respuesta de bodega, igual
    // que el avance. Es lo que permite que la pantalla muestre cuánto
    // queda libre mientras se escanea, que es el momento en que esa
    // información sirve para algo: después de cerrar ya no se puede
    // hacer nada con ella.
    let camion: any = undefined;
    if (capacidad) {
      const piezas = await this.piezasCargadas(ordenId);
      camion = { patente: capacidad.patente ?? null, ...ocupacion(piezas, capacidad) };
    }

    return {
      ...extra,
      avance: calcularAvance({
        posiciones,
        cargadas,
        pendientes: av?.pendientes,
        excluidas: av?.excluidas,
        sinStock: av?.sin_stock,
        danadas: av?.danadas,
        bultos: av?.bultos,
        bultosCargados: av?.bultos_cargados,
      }),
      ...(camion ? { camion } : {}),
    };
  }

  /** Los estados tal como se le muestran a una persona. */
  private enPalabras(estado: string) {
    const nombres: Record<string, string> = {
      pendiente: 'pendiente',
      cargada: 'cargada',
      sin_stock: 'sin stock',
      danada: 'dañada',
      revertida: 'revertida',
      en_bodega: 'en bodega',
      carga_confirmada: 'confirmada',
      carga_parcial: 'cerrada como parcial',
      en_ruta: 'en ruta',
      cerrada: 'cerrada',
      cancelada: 'cancelada',
    };
    return nombres[estado] ?? estado;
  }
}
