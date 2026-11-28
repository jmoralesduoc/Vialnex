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
import { ComunasService } from './comunas.service';

/**
 * Sin @Roles: lo necesitan el vendedor al registrar una venta, el
 * despachador al revisarla y el administrador al cargar un archivo.
 * Restringirlo a un rol dejaria fuera a dos de los tres.
 */
@ApiTags('Comunas')
@ApiBearerAuth()
@ApiHeader({ name: 'X-API-Key', required: true })
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2/comunas')
export class ComunasController {
  constructor(private readonly comunas: ComunasService) {}

  @ApiOperation({
    summary: 'Listar las comunas con su zona tarifaria',
    description:
      'El catálogo que valida la comuna de destino de una venta. La ' +
      'zona viaja con cada comuna porque la determina la comuna, no ' +
      'quien digita: si un archivo de carga trae otra, manda esta.',
  })
  @ApiQuery({
    name: 'region',
    required: false,
    description: 'Filtra por región; compara sin tildes ni mayúsculas',
  })
  @ApiQuery({
    name: 'activa',
    required: false,
    description: "'todas' incluye las dadas de baja; por omisión, solo activas",
  })
  @ApiResponse({ status: 200, description: 'El catálogo' })
  @Get()
  listar(@Query() consulta: Record<string, any>) {
    return this.comunas.listar(consulta);
  }
}
