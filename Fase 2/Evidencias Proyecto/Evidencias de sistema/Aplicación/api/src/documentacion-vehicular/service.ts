import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { POOL_PG } from '../base-datos/base-datos.tokens';
import { DocumentoInput, HistorialQuery, MonitoreoQuery } from './dto';

export function validateDocument(body: DocumentoInput) {
  for (const value of [body.vigente_desde, body.vence_en]) {
    const date = new Date(value + 'T00:00:00.000Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')
      || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value)
      throw new BadRequestException('Fecha de calendario inválida');
  }
  if (body.vence_en < body.vigente_desde) throw new BadRequestException('Vencimiento anterior al inicio de vigencia');
  try {
    const url = new URL(body.archivo_url, 'https://referencia.local');
    if (!/^\/api\/v2\/archivos\/\d{4}-\d{2}\/[a-f0-9]{32}\.(jpg|png|webp|heic|pdf)$/.test(body.archivo_url) && (!/^https:\/\//i.test(body.archivo_url) || url.protocol !== 'https:' || url.username || url.password)) throw new Error();
  } catch { throw new BadRequestException('archivo_url debe ser una URL HTTPS o la ruta devuelta por /api/v2/archivos'); }
}

@Injectable()
export class DocumentacionService {
  constructor(@Inject(POOL_PG) private readonly pool: Pool) {}
  async tipos() {
    return (await this.pool.query(`SELECT codigo,nombre,obligatorio,dias_alerta,activo
      FROM "VialNex".tipos_documento_vehiculo ORDER BY codigo`)).rows;
  }
  async monitoreo(q: MonitoreoQuery) {
    const values = [q.patente?.trim() || null, q.estado || null];
    const where = `WHERE ($1::text IS NULL OR UPPER(patente)=UPPER($1))
      AND ($2::text IS NULL OR estado_documentacion=$2)`;
    const count = await this.pool.query(`SELECT COUNT(*)::text AS total
      FROM "VialNex".v_monitoreo_documental_vehiculos ${where}`, values);
    const data = await this.pool.query(`SELECT * FROM "VialNex".v_monitoreo_documental_vehiculos
      ${where} ORDER BY patente,vehiculo_id LIMIT $3 OFFSET $4`, [...values, q.limit, q.offset]);
    return { data: data.rows, total: count.rows[0].total, limit: q.limit, offset: q.offset };
  }
  private async vehiculo(id: string) {
    const r = await this.pool.query('SELECT id FROM "VialNex".vehiculos WHERE id=$1', [id]);
    if (!r.rows.length) throw new NotFoundException('Vehículo inexistente');
  }
  async detalle(id: string) {
    await this.vehiculo(id);
    return (await this.pool.query(`SELECT * FROM "VialNex".v_documentacion_vehiculos
      WHERE vehiculo_id=$1 ORDER BY tipo_codigo`, [id])).rows;
  }
  async historial(id: string, q: HistorialQuery) {
    await this.vehiculo(id);
    return (await this.pool.query(`SELECT id,vehiculo_id,tipo_vehiculo_codigo,
      tipo,numero_documento,entidad_emisora,archivo_url,vigente_desde,vence_en,
      registrado_por,registrado_en,anulado,observaciones FROM "VialNex".documentos
      WHERE vehiculo_id=$1 AND tipo_vehiculo_codigo IS NOT NULL
      AND ($2::text IS NULL OR tipo_vehiculo_codigo=$2)
      ORDER BY vigente_desde DESC,id DESC LIMIT $3 OFFSET $4`,
    [id, q.tipo_codigo || null, q.limit, q.offset])).rows;
  }
  async registrar(id: string, userId: string, body: DocumentoInput) {
    validateDocument(body);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('vialnex.usuario_id',$1,true)", [userId]);
      const vehicle = await client.query('SELECT id FROM "VialNex".vehiculos WHERE id=$1 FOR UPDATE', [id]);
      if (!vehicle.rows.length) throw new NotFoundException('Vehículo inexistente');
      const type = await client.query(`SELECT codigo,nombre FROM "VialNex".tipos_documento_vehiculo
        WHERE codigo=$1 AND activo`, [body.tipo_codigo]);
      if (!type.rows.length) throw new BadRequestException('Tipo documental inexistente o inactivo');
      const r = await client.query(`INSERT INTO "VialNex".documentos
        (vehiculo_id,tipo,tipo_vehiculo_codigo,archivo_url,vigente_desde,vence_en,
         numero_documento,entidad_emisora,registrado_por,observaciones)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [id, type.rows[0].nombre, body.tipo_codigo, body.archivo_url,
        body.vigente_desde, body.vence_en, body.numero_documento?.trim() || null,
        body.entidad_emisora?.trim() || null, userId, body.observaciones?.trim() || null]);
      await client.query('COMMIT');
      return r.rows[0];
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }
  async anular(id: string, userId: string, motivo: string) {
    if (!motivo.trim()) throw new BadRequestException('Motivo de anulación obligatorio');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('vialnex.usuario_id',$1,true)", [userId]);
      const r = await client.query(`SELECT * FROM "VialNex".documentos WHERE id=$1
        AND vehiculo_id IS NOT NULL AND tipo_vehiculo_codigo IS NOT NULL FOR UPDATE`, [id]);
      if (!r.rows.length) throw new NotFoundException('Documento vehicular inexistente');
      if (r.rows[0].anulado) {
        await client.query('COMMIT');
        return r.rows[0];
      }
      const updated = await client.query(`UPDATE "VialNex".documentos SET anulado=TRUE,
        observaciones=concat_ws(E'\n',NULLIF(observaciones,''),
          '[Anulado por usuario ' || $2::text || ' el ' || CURRENT_TIMESTAMP::text || '] ' || $3::text)
        WHERE id=$1 RETURNING *`, [id, userId, motivo.trim()]);
      await client.query('COMMIT');
      return updated.rows[0];
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined); throw error;
    } finally { client.release(); }
  }
}
