import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseFilters,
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
import { ValidacionConCodigoFilter } from '../comun/validacion-con-codigo.filter';
import { AsignacionDto, CancelarOrdenDto } from './dto/bodega.dto';
import { ListadoOrdenes, OrdenRespuesta } from './dto/orden2.dto';
import { ESTADOS_ORDEN, Ordenes2Service } from './ordenes2.service';

/**
 * Lectura de órdenes de transporte.
 *
 * Por ahora solo lectura. Las escrituras de bodega —escanear, registrar
 * incidencia, cerrar completa o parcial— dependen de reglas que viven
 * en disparadores de la base, y van en el paso siguiente.
 *
 * No lleva @Roles: cualquier usuario con sesión puede leer órdenes. El
 * bodeguero necesita ver la suya, el despachador todas, el vendedor las
 * de sus ventas. Restringir por rol acá, con los nombres equivocados,
 * dejaría gente fuera sin que nadie entienda por qué.
 */
@ApiTags('Órdenes')
@ApiBearerAuth()
@ApiHeader({
  name: 'X-API-Key',
  description: 'Clave de la aplicación: una para la web y otra para la móvil',
  required: true,
})
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2/ordenes')
export class Ordenes2Controller {
  constructor(private readonly ordenes: Ordenes2Service) {}

  @ApiOperation({
    summary: 'Listar órdenes',
    description:
      'Devuelve las órdenes más recientes primero, con su avance de carga. ' +
      'Para la pantalla de bodega: ?estado=en_bodega',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    description:
      'Uno o varios separados por coma: ' + ESTADOS_ORDEN.join(', '),
    example: 'en_bodega,carga_parcial',
  })
  @ApiQuery({ name: 'codigo', required: false, description: 'Búsqueda parcial' })
  @ApiQuery({ name: 'ruta_id', required: false })
  @ApiQuery({ name: 'desde', required: false, example: '2026-10-01' })
  @ApiQuery({
    name: 'hasta',
    required: false,
    example: '2026-10-31',
    description: 'Inclusivo: incluye todo ese día',
  })
  @ApiQuery({
    name: 'reposicion',
    required: false,
    description: 'true = solo reposiciones, false = solo originales',
  })
  @ApiQuery({ name: 'pagina', required: false, example: 1 })
  @ApiQuery({ name: 'tamano', required: false, example: 50, description: 'Máximo 200' })
  @ApiQuery({
    name: 'asignada_a',
    required: false,
    description:
      "'yo' para las órdenes del usuario de la sesión, 'nadie' para las " +
      'que no tiene nadie, o un id.',
    example: 'yo',
  })
  @ApiResponse({ status: 200, type: ListadoOrdenes })
  @Get()
  listar(@Query() consulta: Record<string, any>, @Req() req: any) {
    // 'yo' se traduce acá, contra el token. Si la app mandara el id
    // directamente, cualquiera podría leer la lista de trabajo de otra
    // persona cambiando un número en la URL.
    const filtros =
      consulta.asignada_a === 'yo'
        ? { ...consulta, asignada_a: String(req.usuario.sub) }
        : consulta;
    return this.ordenes.listar(filtros);
  }

  @ApiOperation({
    summary: 'Asignar la orden a un bodeguero',
    description:
      'Despacho o administración. Cuerpo: { usuario_id }. Mandar ' +
      'usuario_id nulo o vacío quita la asignación. Es la salida cuando ' +
      'el asignado no vino a trabajar.',
  })
  @ApiResponse({ status: 200, description: 'Asignada' })
  @ApiResponse({ status: 403, description: 'No es despachador ni administrador' })
  @ApiResponse({ status: 404, description: 'No existe la orden o la persona' })
  @ApiResponse({ status: 409, description: 'La orden ya salió de bodega' })
  @Patch(':id/asignacion')
  asignar(
    @Param('id') id: string,
    @Body() cuerpo: AsignacionDto,
    @Req() req: any,
  ) {
    if (!puedeAsignarOrdenes(req.usuario)) {
      throw new ForbiddenException(
        'Solo despacho o administración asigna órdenes a los bodegueros',
      );
    }
    return this.ordenes.asignar(id, cuerpo?.usuario_id, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Generar la reposición de una carga parcial',
    description:
      'Sin cuerpo. Crea la orden nueva con las posiciones sin stock o ' +
      'dañadas y la devuelve con el mismo formato del detalle. Quién ' +
      'puede y en qué estado lo decide crear_reposicion en la base: ' +
      'despacho o administración, sobre una carga parcial.',
  })
  @ApiResponse({ status: 201, type: OrdenRespuesta })
  @ApiResponse({ status: 403, description: 'SIN_PERMISO' })
  @ApiResponse({ status: 404, description: 'ORDEN_NO_EXISTE' })
  @ApiResponse({
    status: 409,
    description:
      'YA_TIENE_REPOSICION, NO_ES_CARGA_PARCIAL, CARGA_INCONSISTENTE o ' +
      'CODIGO_REPOSICION_EN_USO',
  })
  @Post(':id/reposicion')
  reposicion(@Param('id') id: string, @Req() req: any) {
    // Sin comprobación de rol acá: la hace crear_reposicion. Repetirla
    // en TypeScript sería una segunda copia de la regla.
    return this.ordenes.reposicion(id, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Cancelar una orden',
    description:
      'Despacho o administración. Solo una orden en bodega, sin ruta y ' +
      'sin bultos escaneados. No se borra: queda cancelada, con su ' +
      'motivo en el historial. La venta vuelve a poder despacharse. ' +
      'Acepta el id numérico o el código. Devuelve el detalle de la ' +
      'orden, con el mismo formato de GET /v2/ordenes/:id.\n\n' +
      'Quién puede y desde qué estado lo decide cancelar_orden en la ' +
      'base. Una orden cancelada no se puede descancelar.',
  })
  @ApiResponse({ status: 200, type: OrdenRespuesta, description: 'Cancelada' })
  // Swagger guarda una respuesta por estado HTTP: dos @ApiResponse con
  // el mismo estado se pisan. Por eso los códigos van agrupados.
  @ApiResponse({
    status: 400,
    description:
      'MOTIVO_INVALIDO (falta, solo espacios o más de 500 caracteres) o ' +
      'DATOS_INVALIDOS (el cuerpo no pasa la validación)',
  })
  @ApiResponse({ status: 403, description: 'SIN_PERMISO: no es despacho ni administración' })
  @ApiResponse({ status: 404, description: 'ORDEN_NO_EXISTE' })
  @ApiResponse({
    status: 409,
    description:
      'ORDEN_YA_CANCELADA; ES_REPOSICION (una reposición no se cancela); ' +
      'ORDEN_NO_CANCELABLE (no está en bodega o ya tiene ruta); ' +
      'TIENE_CARGA (tiene bultos escaneados)',
  })
  @UseFilters(ValidacionConCodigoFilter)
  @HttpCode(200)
  @Post(':id/cancelar')
  cancelar(
    @Param('id') id: string,
    @Body() cuerpo: CancelarOrdenDto,
    @Req() req: any,
  ) {
    // Sin comprobación de rol acá: la hace cancelar_orden.
    return this.ordenes.cancelar(id, req.usuario.sub, cuerpo.motivo);
  }

  @ApiOperation({
    summary: 'Detalle de una orden',
    description:
      'Incluye sus guías con el destino de cada venta y todas sus ' +
      'posiciones. Acepta el id numérico o el código de la orden.',
  })
  @ApiResponse({ status: 200, type: OrdenRespuesta })
  @ApiResponse({ status: 404, description: 'No existe la orden' })
  @Get(':id')
  obtener(@Param('id') id: string) {
    return this.ordenes.obtener(id);
  }

  @ApiOperation({
    summary: 'Bitácora de carga de una orden',
    description:
      'Todos los eventos registrados sobre sus posiciones, del más ' +
      'reciente al más antiguo. Va aparte del detalle porque crece con ' +
      'cada escaneo.',
  })
  @ApiResponse({ status: 404, description: 'No existe la orden' })
  @Get(':id/eventos')
  eventos(@Param('id') id: string) {
    return this.ordenes.eventos(id);
  }
}
