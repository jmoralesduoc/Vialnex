import {
  ArgumentsHost, BadRequestException, Body, Catch, Controller, ExceptionFilter,
  Get, HttpException, Logger, Param, Patch, Post, Query, Req, UseFilters, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Jwt2Guard } from '../auth2/jwt2.guard';
import { ApiKeyGuard } from '../clientes/api-key.guard';
import { DocumentacionGuard } from './guard';
import { AnularInput, DocumentoInput, HistorialQuery, MonitoreoQuery } from './dto';
import { DocumentacionService } from './service';

export function exigirId(id: string): string {
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n)
    throw new BadRequestException('ID inválido');
  return id;
}

@Catch()
export class DocumentacionErrorFilter implements ExceptionFilter {
  catch(error: any, host: ArgumentsHost) {
    if (error instanceof HttpException)
      return host.switchToHttp().getResponse().status(error.getStatus()).json(error.getResponse());
    const codigo = error?.code;
    const status = codigo === '23505' ? 409
      : ['23503', '23514', '23502', '22007', '22008'].includes(codigo) ? 422 : 500;
    if (status === 500) new Logger('Documentacion').error(`Fallo documental; código: ${codigo || 'interno'}`);
    host.switchToHttp().getResponse().status(status).json({ statusCode: status,
      message: status === 500 ? 'No se pudo procesar la documentación'
        : 'Los datos incumplen una regla de documentación' });
  }
}

@ApiTags('Documentación vehicular')
@ApiBearerAuth('token')
@ApiSecurity('X-API-Key')
@UseGuards(ApiKeyGuard, Jwt2Guard, DocumentacionGuard)
@UseFilters(DocumentacionErrorFilter)
@Controller('v2/documentacion-vehicular')
export class DocumentacionController {
  constructor(private readonly servicio: DocumentacionService) {}

  @Get('tipos')
  @ApiOperation({ summary: 'Tipos de documento y anticipación de alertas' })
  tipos() { return this.servicio.tipos(); }

  @Get('monitoreo')
  @ApiOperation({ summary: 'Estado documental de los vehículos', description: 'Filtros: patente, estado, limit (1–100), offset.' })
  monitoreo(@Query() q: MonitoreoQuery) { return this.servicio.monitoreo(q); }

  @Get('vehiculos/:id')
  @ApiOperation({ summary: 'Documento seleccionado y vigencia por tipo' })
  detalle(@Param('id') id: string) { return this.servicio.detalle(exigirId(id)); }

  @Get('vehiculos/:id/historial')
  @ApiOperation({ summary: 'Historial, incluidas renovaciones y anulaciones' })
  historial(@Param('id') id: string, @Query() q: HistorialQuery) {
    return this.servicio.historial(exigirId(id), q);
  }

  @Post('vehiculos/:id/documentos')
  @ApiOperation({ summary: 'Registrar o renovar un documento sin eliminar el anterior' })
  registrar(@Param('id') id: string, @Body() body: DocumentoInput, @Req() req: any) {
    return this.servicio.registrar(exigirId(id), exigirId(String(req.usuario.sub)), body);
  }

  @Patch('documentos/:id/anular')
  @ApiOperation({ summary: 'Anular conservando el historial y el motivo' })
  anular(@Param('id') id: string, @Body() body: AnularInput, @Req() req: any) {
    return this.servicio.anular(exigirId(id), exigirId(String(req.usuario.sub)), body.motivo);
  }
}
