import {
  Body,
  Controller,
  Get,
  HttpCode,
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
import { CargaVentasDto, GenerarOrdenDto, VentaDto } from './dto/venta.dto';
import { VentasService } from './ventas.service';

/**
 * Sin @Roles: el permiso lo decide la base.
 *
 * 'registrar_venta' exige rol vendedor o administrador con acceso web, y
 * 'generar_orden_venta' exige despachador o administrador. Repetir esa
 * comprobacion aca serian dos reglas que algun dia dejan de coincidir.
 */
@ApiTags('Ventas')
@ApiBearerAuth()
@ApiHeader({ name: 'X-API-Key', required: true })
@UseGuards(ApiKeyGuard, Jwt2Guard)
@Controller('v2')
export class VentasController {
  constructor(private readonly ventas: VentasService) {}

  @ApiOperation({
    summary: 'Listar ventas',
    description:
      '?sin_orden=true devuelve las que esperan que se les genere su ' +
      'orden de transporte, que es la pantalla de despacho.',
  })
  @ApiQuery({ name: 'estado', required: false, description: 'registrada, confirmada o anulada' })
  @ApiQuery({ name: 'sin_orden', required: false, description: 'true: solo las que no tienen orden' })
  @ApiQuery({ name: 'cliente', required: false, description: 'Búsqueda parcial por nombre' })
  @ApiQuery({ name: 'mias', required: false, description: 'true: solo las del vendedor que consulta' })
  @ApiResponse({ status: 200, description: 'El listado' })
  @Get('ventas')
  listar(@Query() consulta: Record<string, any>, @Req() req: any) {
    return this.ventas.listar(consulta, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Detalle de una venta',
    description:
      'Con sus líneas y el precio que les aplicó la tarifa. Evita que ' +
      'la pantalla de detalle tenga que traerse el listado completo ' +
      'para buscar una.',
  })
  @ApiResponse({ status: 200, description: 'La venta' })
  @ApiResponse({ status: 404, description: 'No existe' })
  @Get('ventas/:id')
  obtener(@Param('id') id: string) {
    return this.ventas.obtener(Number(id));
  }

  @ApiOperation({
    summary: 'Registrar una venta',
    description:
      'Cotiza cada producto contra la tarifa vigente de la zona que ' +
      'determina la comuna de destino. El cliente se busca por RUT y se ' +
      'crea si no estaba.',
  })
  @ApiResponse({ status: 201, description: 'Creada, con su detalle cotizado' })
  @ApiResponse({ status: 422, description: 'Comuna desconocida, sin tarifa o sin tramo' })
  @Post('ventas')
  crear(@Body() cuerpo: VentaDto, @Req() req: any) {
    return this.ventas.crear(cuerpo, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Carga masiva de ventas',
    description:
      'Cada venta se procesa por separado: las correctas entran y las ' +
      'que fallan se informan con su motivo. Un archivo con una fila ' +
      'mala no obliga a rehacer el resto.',
  })
  @ApiResponse({ status: 200, description: 'Resumen con creadas y rechazadas' })
  @Post('ventas/carga')
  @HttpCode(200)
  carga(@Body() cuerpo: CargaVentasDto, @Req() req: any) {
    return this.ventas.carga(cuerpo, req.usuario.sub);
  }

  @ApiOperation({
    summary: 'Generar la orden de transporte de una venta',
    description:
      'Crea la orden con su guía y una posición por cada línea. Si no ' +
      'se mandan las posiciones, se arman solas con un código de barras ' +
      'generado. Una venta que ya tiene orden responde 409.',
  })
  @ApiResponse({ status: 201, description: 'La orden creada' })
  @ApiResponse({ status: 409, description: 'La venta ya tiene orden' })
  @Post('ordenes')
  generarOrden(@Body() cuerpo: GenerarOrdenDto, @Req() req: any) {
    return this.ventas.generarOrden(cuerpo, req.usuario.sub);
  }
}
