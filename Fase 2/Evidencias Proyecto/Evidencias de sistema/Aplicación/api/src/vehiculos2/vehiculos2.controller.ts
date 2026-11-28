import { Controller, Get, Query, UseGuards } from '@nestjs/common';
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
import { Vehiculos2Service } from './vehiculos2.service';

/**
 * Sin @Roles, igual que el resto de /v2/ordenes.
 *
 * El bodeguero tiene que poder leer esta lista para cerrar la carga, y
 * el administrador para revisar desde la web. Restringirlo a un rol
 * dejaria fuera a uno de los dos.
 */
@ApiTags('Vehiculos')
@ApiBearerAuth()
@ApiHeader({ name: 'X-API-Key', required: true })
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2/vehiculos')
export class Vehiculos2Controller {
  constructor(private readonly vehiculos: Vehiculos2Service) {}

  @ApiOperation({
    summary: 'Listar vehiculos',
    description:
      'Para el selector de patente del cierre de carga. Por omision ' +
      'devuelve solo los operativos.',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    description:
      "operativo (por omision), mantenimiento, fuera_servicio, o 'todos'",
  })
  @ApiResponse({ status: 200, description: 'La lista' })
  @Get()
  listar(@Query() consulta: Record<string, any>) {
    return this.vehiculos.listar(consulta);
  }
}
