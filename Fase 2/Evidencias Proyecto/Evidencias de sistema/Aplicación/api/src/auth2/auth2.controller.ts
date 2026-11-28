import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags,
} from '@nestjs/swagger';

import { ApiKeyGuard } from '../clientes/api-key.guard';
import { Auth2Service } from './auth2.service';
import { Login2Dto, RespuestaLogin } from './dto/login2.dto';
import { LoginMovilDto } from './dto/login-movil.dto';
import { MovilService } from './movil.service';
import { Jwt2Guard } from './jwt2.guard';

@ApiTags('Autenticación')
@ApiHeader({
  name: 'X-API-Key',
  description: 'Clave de la aplicación: una para la web y otra para la móvil',
  required: true,
})
@UseGuards(ApiKeyGuard)
@Controller('v2/auth')
export class Auth2Controller {
  constructor(
    private readonly auth: Auth2Service,
    private readonly movil: MovilService,
  ) {}

  @ApiOperation({
    summary: 'Iniciar sesión desde la aplicación móvil',
    description:
      'Valida en orden: que el usuario exista, la contraseña, que la cuenta ' +
      'esté activa, que tenga habilitada la aplicación móvil, y que tenga ' +
      'exactamente un rol con perfil móvil (bodega o transporte).',
  })
  @ApiResponse({ status: 200, description: 'Entrega el token y el perfil (bodega o conductor)' })
  @ApiResponse({ status: 404, description: 'El usuario no existe' })
  @ApiResponse({ status: 401, description: 'Contraseña incorrecta' })
  @ApiResponse({ status: 403, description: 'Solo habilitado para web, sin rol móvil, o cuenta desactivada' })
  @ApiResponse({ status: 409, description: 'Error de asignación múltiple: más de un rol móvil' })
  @HttpCode(200)
  @Post('login-movil')
  loginMovil(@Body() dto: LoginMovilDto) {
    return this.movil.ingresar(dto.email, dto.clave);
  }

  @ApiOperation({
    summary: 'Iniciar sesión',
    description:
      'Se entra con el correo. Devuelve un token y los roles del usuario, ' +
      'que pueden ser varios.',
  })
  @ApiResponse({ status: 200, type: RespuestaLogin })
  @ApiResponse({ status: 401, description: 'Correo o contraseña incorrectos' })
  @HttpCode(200)
  @Post('login')
  login(@Body() dto: Login2Dto, @Req() req: any) {
    // Si el cliente no declara plataforma, se usa la del X-API-Key
    return this.auth.ingresar(
      dto.email,
      dto.clave,
      dto.plataforma ?? req.cliente?.plataforma,
    );
  }

  @ApiOperation({ summary: 'Datos del token actual' })
  @ApiBearerAuth()
  @UseGuards(Jwt2Guard)
  @Get('yo')
  yo(@Req() req: any) {
    return { ...req.usuario, cliente: req.cliente?.codigo };
  }
}
