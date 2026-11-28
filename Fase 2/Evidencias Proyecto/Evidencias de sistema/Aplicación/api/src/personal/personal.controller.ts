import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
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
import { CrearPersonalDto, ModificarPersonalDto } from './dto/personal.dto';
import { PersonalService } from './personal.service';

@ApiTags('Personal')
@ApiBearerAuth()
@ApiHeader({ name: 'X-API-Key', required: true })
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2/personal')
export class PersonalController {
  constructor(private readonly personal: PersonalService) {}

  @ApiOperation({
    summary: 'Conductores y bodegueros',
    description:
      'Las fichas de operación. Ojo: "id" es el de la FICHA, que es el ' +
      'que va en conductor_id al crear una ruta. "usuarioId" es el de ' +
      'la cuenta. No son lo mismo.',
  })
  @ApiQuery({ name: 'rol', required: false, description: 'transporte o bodega' })
  @ApiQuery({ name: 'usuario_id', required: false, description: 'La ficha de esa cuenta' })
  @ApiQuery({ name: 'todos', required: false, description: 'true: incluye inactivos' })
  @ApiResponse({ status: 200, description: 'El listado' })
  @Get()
  listar(@Query() consulta: Record<string, any>) {
    return this.personal.listar(consulta);
  }

  @ApiOperation({
    summary: 'Crear la ficha de una cuenta',
    description:
      'La cuenta se crea en Registro de usuarios; esto le agrega su ' +
      'ficha de operación. El nombre y el RUT se copian de la cuenta: ' +
      'son el mismo dato y no se editan por separado.',
  })
  @ApiResponse({ status: 201, description: 'La ficha creada' })
  @ApiResponse({ status: 409, description: 'Esa cuenta ya tiene ficha' })
  @Post()
  crear(@Body() cuerpo: CrearPersonalDto, @Req() req: any) {
    return this.personal.crear(cuerpo, req.usuario.sub);
  }

  @ApiOperation({ summary: 'Detalle de una ficha' })
  @ApiResponse({ status: 200, description: 'La ficha' })
  @Get(':id')
  obtener(@Param('id') id: string) {
    return this.personal.obtener(Number(id));
  }

  @ApiOperation({
    summary: 'Modificar una ficha',
    description:
      'Cargo, licencia, camión habitual y si está activa. El nombre y ' +
      'el RUT se cambian en la cuenta.',
  })
  @ApiResponse({ status: 200, description: 'La ficha' })
  @Put(':id')
  modificar(
    @Param('id') id: string,
    @Body() cuerpo: ModificarPersonalDto,
    @Req() req: any,
  ) {
    return this.personal.modificar(Number(id), cuerpo, req.usuario.sub);
  }
}
