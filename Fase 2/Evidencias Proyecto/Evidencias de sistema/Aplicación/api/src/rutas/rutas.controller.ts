import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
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
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { Jwt2Guard } from '../auth2/jwt2.guard';
import { ApiKeyGuard } from '../clientes/api-key.guard';
import { ValidacionConCodigoFilter } from '../comun/validacion-con-codigo.filter';
import { EntregaDto } from './dto/entrega.dto';
import { OrdenParadasDto } from './dto/orden-paradas.dto';
import { UbicacionDto } from './dto/ubicacion.dto';
import { RutasService } from './rutas.service';

/**
 * Perfil de transporte: la ruta del dia, sus paradas y la entrega.
 *
 * Sin @Roles. Quien puede usar esto lo decide la base: 'rutas' apunta a
 * la ficha de 'personal' de la persona, y 'registrar_entrega' exige que
 * ademas tenga el rol transporte. Un filtro por rol aca seria una
 * tercera regla que puede quedar desalineada de esas dos.
 */
@ApiTags('Ruta y entrega')
@ApiBearerAuth()
@ApiHeader({ name: 'X-API-Key', required: true })
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2')
export class RutasController {
  constructor(private readonly rutas: RutasService) {}

  @ApiOperation({
    summary: 'Reordenar las paradas',
    description:
      'El conductor arma su recorrido. Manda todos los id de parada ' +
      'en el orden que quiere, o { "sugerir": true } para que la API ' +
      'proponga uno agrupando por comuna. Una parada de la tarde no ' +
      'puede quedar antes de una de la mañana, y lo ya entregado no se ' +
      'mueve.',
  })
  @ApiResponse({ status: 200, description: 'La ruta con sus paradas renumeradas' })
  @ApiResponse({ status: 409, description: 'Rompe una franja, o mueve algo ya entregado' })
  @Post('rutas/:id/orden')
  @HttpCode(200)
  ordenar(
    @Param('id') id: string,
    @Body() cuerpo: OrdenParadasDto,
    @Req() req: any,
  ) {
    return this.rutas.ordenar(id, cuerpo, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Mi ruta',
    description:
      'La ruta abierta del conductor con sus paradas en orden. Un 404 ' +
      'con código SIN_RUTA significa que todavía no le asignaron una: ' +
      'es una situación normal, no un error.',
  })
  @ApiResponse({ status: 200, description: 'La ruta con sus paradas' })
  @ApiResponse({ status: 404, description: 'SIN_RUTA o SIN_PERSONAL' })
  @Get('rutas/mia')
  mia(@Req() req: any) {
    return this.rutas.mia(req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Mis rutas cerradas',
    description:
      'Reporte del conductor: sus rutas cerradas entre dos fechas ' +
      '(las dos incluidas, máximo 31 días), con el resultado de cada parada.',
  })
  @ApiQuery({ name: 'desde', required: true, description: 'AAAA-MM-DD' })
  @ApiQuery({ name: 'hasta', required: true, description: 'AAAA-MM-DD' })
  @ApiResponse({ status: 200, description: 'Las rutas con sus paradas' })
  @ApiResponse({ status: 422, description: 'Fechas inválidas o rango mayor a 31 días' })
  // Dos segmentos: no choca con GET v2/rutas/:id de planificacion.
  @Get('rutas/mias/cerradas')
  cerradas(
    @Query('desde') desde: string,
    @Query('hasta') hasta: string,
    @Req() req: any,
  ) {
    return this.rutas.cerradas(req.usuario.sub, desde, hasta);
  }

  @ApiOperation({
    summary: 'Iniciar la ruta',
    description:
      'El camión salió. Marca la ruta en ejecución y pasa a «en ruta» ' +
      'las órdenes que lleva encima.',
  })
  @ApiResponse({ status: 200, description: 'Iniciada; devuelve la ruta' })
  @ApiResponse({ status: 409, description: 'Ya iniciada o ya cerrada' })
  @Post('rutas/:id/iniciar')
  @HttpCode(200)
  iniciar(@Param('id') id: string, @Req() req: any) {
    return this.rutas.iniciar(id, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Terminar la ruta',
    description:
      'Solo cuando todas las paradas tengan entrega registrada. Una ' +
      'entrega fallida también cuenta como registrada.',
  })
  @ApiResponse({ status: 200, description: 'Cerrada' })
  @ApiResponse({ status: 409, description: 'PARADAS_PENDIENTES' })
  @Post('rutas/:id/terminar')
  @HttpCode(200)
  terminar(@Param('id') id: string, @Req() req: any) {
    return this.rutas.terminar(id, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Registrar la ubicación del camión',
    description:
      'Un punto GPS medido por el teléfono. «:id» acepta el número de la ' +
      'ruta o su código (RT-20261126-1). Solo el conductor asignado y ' +
      'solo con la ruta en curso.',
  })
  @ApiParam({ name: 'id', example: 'RT-20261126-1' })
  @ApiResponse({ status: 201, description: 'Guardada' })
  @ApiResponse({ status: 400, description: 'DATOS_INVALIDOS' })
  @ApiResponse({ status: 403, description: 'NO_ES_SU_RUTA' })
  @ApiResponse({ status: 404, description: 'SIN_RUTA o SIN_PERSONAL' })
  @ApiResponse({ status: 409, description: 'RUTA_NO_INICIADA o RUTA_TERMINADA' })
  @Post('rutas/:id/ubicaciones')
  @UseFilters(ValidacionConCodigoFilter)
  ubicacion(
    @Param('id') id: string,
    @Body() cuerpo: UbicacionDto,
    @Req() req: any,
  ) {
    return this.rutas.registrarUbicacion(id, req.usuario.sub, cuerpo);
  }

  @ApiOperation({
    summary: 'Detalle de una parada',
    description:
      'Destino y bultos que siguen arriba del camión para esa guía.',
  })
  @ApiResponse({ status: 200, description: 'La parada con sus bultos' })
  @ApiResponse({ status: 403, description: 'Es de la ruta de otro conductor' })
  @Get('paradas/:id')
  parada(@Param('id') id: string, @Req() req: any) {
    return this.rutas.parada(id, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Motivos de entrega fallida',
    description:
      'El catálogo para el selector. Agrupable por responsabilidad: ' +
      'cliente, transportista o fuerza mayor.',
  })
  @ApiResponse({ status: 200, description: 'El catálogo' })
  @Get('motivos-entrega-fallida')
  motivos() {
    return this.rutas.motivos();
  }

  @ApiOperation({
    summary: 'Registrar la entrega de una parada',
    description:
      'Fotografía siempre; firma solo si se entregó algo; motivo solo ' +
      'si la parada falló completa. Sin la lista «bultos», el servidor ' +
      'la deduce: una entrega exitosa los marca todos entregados y una ' +
      'fallida los marca todos devueltos.',
  })
  @ApiResponse({ status: 200, description: 'Registrada; dice si cerró la orden' })
  @ApiResponse({ status: 409, description: 'Ruta no iniciada o parada ya entregada' })
  @ApiResponse({ status: 422, description: 'Falta evidencia, motivo o algún bulto' })
  @Post('paradas/:id/entrega')
  @HttpCode(200)
  entregar(
    @Param('id') id: string,
    @Body() cuerpo: EntregaDto,
    @Req() req: any,
  ) {
    return this.rutas.entregar(id, req.usuario.sub, cuerpo);
  }
}
