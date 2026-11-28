import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Jwt2Guard } from '../auth2/jwt2.guard';
import { ApiKeyGuard } from '../clientes/api-key.guard';
import { esAdministrador } from '../comun/es-administrador';
import { BodegaService } from './bodega.service';
import {
  ConfirmarDto,
  EscanearDto,
  IncidenciaDto,
  RevertirDto,
  VehiculoDto,
} from './dto/bodega.dto';

/**
 * Carga en bodega: escanear, registrar incidencias y cerrar.
 *
 * Todo exige sesión. No lleva @Roles porque el administrador también
 * tiene que poder corregir desde la web, y restringir al rol 'bodega'
 * lo dejaría fuera.
 */
@ApiTags('Bodega')
@ApiBearerAuth()
@ApiHeader({ name: 'X-API-Key', required: true })
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2/ordenes')
export class BodegaController {
  constructor(private readonly bodega: BodegaService) {}

  @ApiOperation({
    summary: 'Escanear una posición',
    description:
      'Marca como cargada la posición cuyo código de barras se envía. ' +
      'Devuelve el avance actualizado de la orden.',
  })
  @ApiResponse({ status: 200, description: 'Cargada; incluye el avance' })
  @ApiResponse({ status: 404, description: 'El código no está en esta orden' })
  @ApiResponse({ status: 409, description: 'Ya estaba cargada, o la orden ya se cerró' })
  @Post(':id/escanear')
  @HttpCode(200)
  escanear(@Param('id') id: string, @Body() cuerpo: EscanearDto, @Req() req: any) {
    return this.bodega.escanear(
      id, cuerpo.codigo_barras, req.usuario.sub, esAdministrador(req.usuario),
    );
  }

  @ApiOperation({
    summary: 'Elegir el vehículo de la carga',
    description:
      'Se llama ANTES de empezar a escanear. A partir de ahí cada ' +
      'escaneo comprueba que lo que se carga quepa, y la respuesta ' +
      'trae cuánto lleva el camión y cuánto le queda. Se puede cambiar ' +
      'a mitad de carga si lo ya cargado cabe en el vehículo nuevo.',
  })
  @ApiResponse({ status: 200, description: 'Elegido; incluye la ocupación' })
  @ApiResponse({ status: 403, description: 'La orden está asignada a otra persona' })
  @ApiResponse({ status: 404, description: 'El vehículo no existe' })
  @ApiResponse({ status: 409, description: 'No está operativo, o lo ya cargado no cabe' })
  @Post(':id/vehiculo')
  @HttpCode(200)
  vehiculo(@Param('id') id: string, @Body() cuerpo: VehiculoDto, @Req() req: any) {
    return this.bodega.elegirVehiculo(
      id, cuerpo.vehiculo_id, req.usuario.sub, esAdministrador(req.usuario),
    );
  }

  @ApiOperation({
    summary: 'Capacidad del camión de la orden',
    description:
      'La ocupación de todo el vehículo elegido para la orden, sumando ' +
      'lo cargado de las órdenes que lo comparten y aún no salen. ' +
      'Peso, volumen, porcentajes, lo disponible y qué órdenes van a bordo.',
  })
  @ApiResponse({ status: 200, description: 'La ocupación del camión' })
  @ApiResponse({ status: 404, description: 'La orden no existe' })
  @ApiResponse({ status: 422, description: 'ORDEN_SIN_VEHICULO: aún no se elige el camión' })
  @Get(':id/capacidad')
  capacidad(@Param('id') id: string) {
    return this.bodega.capacidadOrden(id);
  }

  @ApiOperation({
    summary: 'Registrar una incidencia',
    description:
      'Excluye la posición de la carga por falta de stock o por daño. ' +
      'El daño exige fotografía.',
  })
  @ApiResponse({ status: 200, description: 'Registrada; incluye el avance' })
  @ApiResponse({ status: 422, description: 'Tipo inválido o falta la fotografía' })
  @ApiResponse({ status: 409, description: 'La posición ya estaba marcada' })
  @Post(':id/posiciones/:posicionId/incidencia')
  @HttpCode(200)
  incidencia(
    @Param('id') id: string,
    @Param('posicionId') posicionId: string,
    @Body() cuerpo: IncidenciaDto,
    @Req() req: any,
  ) {
    return this.bodega.incidencia(
      id, posicionId, cuerpo.tipo, cuerpo.evidencia_url,
      cuerpo.observacion, req.usuario.sub, esAdministrador(req.usuario),
    );
  }

  @ApiOperation({
    summary: 'Corregir una posición marcada',
    description:
      'Devuelve a pendiente una posición marcada por error, para poder ' +
      'volver a escanearla. La nota es obligatoria y queda en el ' +
      'historial junto a la marca que se revierte: nada se borra. Solo ' +
      'mientras la orden sigue en bodega.',
  })
  @ApiResponse({ status: 200, description: 'Revertida; incluye el avance' })
  @ApiResponse({ status: 422, description: 'Falta la nota' })
  @ApiResponse({ status: 409, description: 'Ya estaba pendiente, o la orden ya no admite carga' })
  @Post(':id/posiciones/:posicionId/revertir')
  @HttpCode(200)
  revertir(
    @Param('id') id: string,
    @Param('posicionId') posicionId: string,
    @Body() cuerpo: RevertirDto,
    @Req() req: any,
  ) {
    return this.bodega.revertir(
      id, posicionId, cuerpo.nota, req.usuario.sub, esAdministrador(req.usuario),
    );
  }

  @ApiOperation({
    summary: 'Cerrar la carga',
    description:
      'Completa o parcial: lo decide el estado de las posiciones, no un ' +
      'parámetro. Exige que ninguna quede pendiente y que se indique el ' +
      'vehículo en que se cargó, de GET /v2/vehiculos.',
  })
  @ApiResponse({ status: 200, description: 'Cerrada; dice si quedó completa o parcial' })
  @ApiResponse({ status: 422, description: 'Quedan posiciones sin revisar, o falta el vehículo' })
  @ApiResponse({ status: 409, description: 'No se cargó ninguna posición, o el vehículo no está operativo' })
  @ApiResponse({ status: 404, description: 'El vehículo no existe' })
  @Post(':id/confirmar')
  @HttpCode(200)
  confirmar(
    @Param('id') id: string,
    @Body() cuerpo: ConfirmarDto,
    @Req() req: any,
  ) {
    return this.bodega.confirmar(
      id, req.usuario.sub, cuerpo?.vehiculo_id, esAdministrador(req.usuario),
    );
  }
}
