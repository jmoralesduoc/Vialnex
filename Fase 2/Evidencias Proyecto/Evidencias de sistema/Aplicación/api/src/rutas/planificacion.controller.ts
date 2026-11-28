import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { Jwt2Guard } from '../auth2/jwt2.guard';
import { ApiKeyGuard } from '../clientes/api-key.guard';
import { puedeAsignarOrdenes } from '../comun/es-administrador';
import { AsignarOrdenesDto, CrearRutaDto } from './dto/planificacion.dto';
import { PlanificacionService } from './planificacion.service';

/**
 * Sin @Roles: el permiso lo deciden crear_ruta, asignar_orden_ruta y
 * cerrar_ruta, que exigen despachador o administrador con acceso web.
 */
@ApiTags('Rutas (planificación)')
@ApiBearerAuth()
@ApiHeader({ name: 'X-API-Key', required: true })
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2/rutas')
export class PlanificacionController {
  constructor(private readonly rutas: PlanificacionService) {}

  @ApiOperation({ summary: 'Listar rutas' })
  @ApiQuery({ name: 'estado', required: false, description: 'planificada, en_ruta o cerrada' })
  @ApiQuery({ name: 'abiertas', required: false, description: 'true: planificadas y en ruta' })
  @ApiQuery({ name: 'fecha', required: false, description: 'AAAA-MM-DD' })
  @ApiResponse({ status: 200, description: 'El listado con su avance' })
  @Get()
  listar(@Query() consulta: Record<string, any>) {
    return this.rutas.listar(consulta);
  }

  @ApiOperation({
    summary: 'Crear una ruta',
    description:
      'El código se genera solo si no se manda. Las órdenes se asignan ' +
      'en el orden en que llegan: ese orden es el recorrido.',
  })
  @ApiResponse({ status: 201, description: 'La ruta con sus paradas' })
  @ApiResponse({ status: 409, description: 'Una orden ya está en otra ruta' })
  @Post()
  crear(@Body() cuerpo: CrearRutaDto, @Req() req: any) {
    return this.rutas.crear(cuerpo, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Última ubicación de cada ruta abierta',
    description:
      'Para el mapa de despacho. Solo usuarios web de despacho o ' +
      'administración. Cada elemento: { patente, rutaId, lat, lng, ' +
      'velocidadKmh, registradaEn }.',
  })
  @ApiResponse({ status: 200, description: 'Las posiciones' })
  @ApiResponse({ status: 403, description: 'No es despacho ni administración web' })
  // Antes de ':id': si no, Nest toma «ubicaciones» como un id.
  @Get('ubicaciones')
  ubicaciones(@Req() req: any) {
    // La sesion movil queda fuera aunque el rol sea de administrador:
    // solo el login web exige u.web.
    if (req.usuario?.plataforma === 'movil' || !puedeAsignarOrdenes(req.usuario)) {
      throw new ForbiddenException(
        'Solo despacho o administración, desde la web, ve las ubicaciones',
      );
    }
    return this.rutas.ubicaciones();
  }

  @ApiOperation({ summary: 'Detalle de una ruta con sus paradas' })
  @ApiResponse({ status: 200, description: 'La ruta' })
  @Get(':id')
  obtener(@Param('id') id: string) {
    return this.rutas.obtener(Number(id));
  }

  @ApiOperation({ summary: 'Agregar órdenes a una ruta' })
  @ApiResponse({ status: 201, description: 'La ruta con sus paradas' })
  @Post(':id/ordenes')
  asignar(
    @Param('id') id: string,
    @Body() cuerpo: AsignarOrdenesDto,
    @Req() req: any,
  ) {
    return this.rutas.asignar(Number(id), cuerpo, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Cerrar una ruta',
    description:
      'Se cierra desde la web: la base exige despachador o ' +
      'administrador. El conductor termina su recorrido pero no cierra.',
  })
  @ApiResponse({ status: 201, description: 'La ruta cerrada' })
  @Post(':id/cerrar')
  cerrar(@Param('id') id: string, @Req() req: any) {
    return this.rutas.cerrar(Number(id), req.usuario.sub);
  }
}
