import {
  Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags,
} from '@nestjs/swagger';

import { Jwt2Guard, Roles } from '../auth2/jwt2.guard';
import { ApiKeyGuard } from '../clientes/api-key.guard';
import {
  CambiarClaveDto,
  CrearUsuarioDto,
  ModificarUsuarioDto,
  RolDto,
  RolRespuesta,
  UsuarioRespuesta,
} from './dto/usuario2.dto';
import { Usuarios2Service } from './usuarios2.service';

@ApiTags('Usuarios y roles')
@ApiHeader({ name: 'X-API-Key', description: 'Clave de la aplicación', required: true })
@ApiBearerAuth()
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2')
export class Usuarios2Controller {
  constructor(private readonly s: Usuarios2Service) {}

  @ApiResponse({ status: 200, type: [RolRespuesta] })
  @ApiOperation({ summary: 'Listar los roles disponibles',
    description:
      'Alimenta las casillas de la pantalla de usuarios. Cada rol dice ' +
      'dónde sirve (web, movil) y qué pantalla abre en el teléfono ' +
      '(perfilMovil). La pantalla NO debe tener la lista escrita a mano.' })
  @Get('roles')
  roles() {
    return this.s.roles();
  }

  @ApiOperation({ summary: 'Crear un rol' })
  @ApiResponse({ status: 201, type: RolRespuesta })
  @ApiResponse({ status: 409, description: 'Ya existe un rol con ese nombre' })
  @ApiResponse({ status: 422, description: 'Combinación de banderas no válida' })
  @Roles('administrador')
  @Post('roles')
  crearRol(@Body() cuerpo: RolDto) {
    return this.s.crearRol(cuerpo as any);
  }

  @ApiOperation({ summary: 'Modificar un rol',
    description:
      'Para sacar un rol de circulación se le quitan las dos banderas. ' +
      'No hay DELETE: borrarlo se llevaría las asignaciones de quienes ' +
      'lo tenían.' })
  @ApiResponse({ status: 200, type: RolRespuesta })
  @Roles('administrador')
  @Put('roles/:id')
  modificarRol(@Param('id') id: string, @Body() cuerpo: RolDto) {
    return this.s.modificarRol(id, cuerpo as any);
  }

  @ApiOperation({ summary: 'Mis propios datos' })
  @Get('usuarios/yo')
  yo(@Req() req: any) {
    return this.s.obtener(req.usuario.sub);
  }

  @ApiOperation({ summary: 'Listar usuarios' })
  @ApiQuery({ name: 'buscar', required: false, description: 'Por nombre o correo' })
  @ApiQuery({ name: 'rol', required: false, example: 'despachador' })
  @ApiQuery({ name: 'activo', required: false, enum: ['true', 'false'] })
  @ApiQuery({ name: 'pagina', required: false, example: 1 })
  @ApiQuery({ name: 'limite', required: false, example: 50 })
  @Roles('administrador')
  @Get('usuarios')
  listar(@Query() filtros: Record<string, any>) {
    return this.s.listar(filtros);
  }

  @ApiOperation({ summary: 'Obtener un usuario' })
  @ApiResponse({ status: 200, type: UsuarioRespuesta })
  @Roles('administrador')
  @Get('usuarios/:id')
  obtener(@Param('id') id: string) {
    return this.s.obtener(id);
  }

  @ApiOperation({ summary: 'Crear un usuario',
    description: 'La contraseña se guarda hasheada con bcrypt y nunca vuelve en la respuesta.' })
  @ApiResponse({ status: 201, type: UsuarioRespuesta })
  @ApiResponse({ status: 409, description: 'Ya existe un usuario con ese correo' })
  @ApiResponse({ status: 422, description: 'Datos inválidos' })
  @Roles('administrador')
  @Post('usuarios')
  crear(@Body() dto: CrearUsuarioDto) {
    return this.s.crear(dto as any);
  }

  @ApiOperation({ summary: 'Modificar un usuario',
    description: 'Los roles enviados REEMPLAZAN los que tenía.' })
  @Roles('administrador')
  @Put('usuarios/:id')
  modificar(
    @Param('id') id: string,
    @Body() dto: ModificarUsuarioDto,
    @Req() req: any,
  ) {
    return this.s.modificar(id, dto as any, req.usuario.sub);
  }

  @ApiOperation({ summary: 'Cambiar contraseña',
    description: 'La propia exige la actual. Un administrador puede restablecer la de otro.' })
  @Patch('usuarios/:id/clave')
  cambiarClave(
    @Param('id') id: string,
    @Body() dto: CambiarClaveDto,
    @Req() req: any,
  ) {
    return this.s.cambiarClave(id, dto as any, req.usuario.sub, req.usuario.roles ?? []);
  }

  @ApiOperation({ summary: 'Desactivar un usuario',
    description: 'No borra la fila: el historial de lo que hizo la referencia.' })
  @ApiResponse({ status: 409, description: 'Dejaría el sistema sin administrador activo' })
  @Roles('administrador')
  @Delete('usuarios/:id')
  desactivar(@Param('id') id: string, @Req() req: any) {
    return this.s.desactivar(id, req.usuario.sub);
  }

  @ApiOperation({ summary: 'Reactivar un usuario' })
  @Roles('administrador')
  @Patch('usuarios/:id/reactivar')
  reactivar(@Param('id') id: string, @Req() req: any) {
    return this.s.reactivar(id, req.usuario.sub);
  }
}
