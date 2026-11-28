import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { ApiKeyGuard } from '../clientes/api-key.guard';
import {
  ConfirmarCodigoDto,
  MensajeRespuesta,
  SolicitarCodigoDto,
} from './dto/recuperacion.dto';
import { RecuperacionService } from './recuperacion.service';

/**
 * Crear o recuperar la contraseña.
 *
 * Son los dos únicos endpoints que NO piden token: quien los usa es
 * precisamente alguien que no puede iniciar sesión. Sí piden la clave de
 * aplicación, igual que el login, para que solo los llamen la web y la
 * app móvil.
 */
@ApiTags('Autenticación')
@ApiHeader({
  name: 'X-API-Key',
  description: 'Clave de la aplicación: una para la web y otra para la móvil',
  required: true,
})
@UseGuards(ApiKeyGuard)
@Controller('v2/auth/clave')
export class RecuperacionController {
  constructor(private readonly servicio: RecuperacionService) {}

  @ApiOperation({
    summary: 'Pedir un código para crear o recuperar la contraseña',
    description:
      'Envía un código de 6 dígitos al correo registrado. Sirve para los ' +
      'dos casos de la pantalla de ingreso: «crear mi contraseña» la ' +
      'primera vez, y «olvidé mi contraseña».\n\n' +
      'Responde SIEMPRE 200 con el mismo mensaje, exista o no el correo: ' +
      'decir que no existe permitiría averiguar quién tiene cuenta ' +
      'probando direcciones.\n\n' +
      'No se puede enviar la contraseña actual porque el sistema no la ' +
      'conoce: en la base hay un hash, no la clave.',
  })
  @ApiResponse({ status: 200, type: MensajeRespuesta })
  @ApiResponse({ status: 422, description: 'El correo no tiene formato válido' })
  @Post('solicitar')
  @HttpCode(200)
  solicitar(@Body() cuerpo: SolicitarCodigoDto, @Req() req: any) {
    // La IP queda registrada para poder revisar después quién pidió
    // códigos en ráfaga. X-Forwarded-For lo pone nginx o el túnel de
    // Cloudflare; sin eso llegaría siempre la IP del proxy.
    const ip =
      (req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() ||
      req.ip ||
      undefined;
    return this.servicio.solicitar(cuerpo.email, ip);
  }

  @ApiOperation({
    summary: 'Confirmar el código y dejar la contraseña nueva',
    description:
      'El código vence a los 15 minutos, sirve una sola vez y se anula a ' +
      'los 5 intentos fallidos. Al usarlo se invalidan los demás códigos ' +
      'pendientes de esa persona.',
  })
  @ApiResponse({ status: 200, type: MensajeRespuesta })
  @ApiResponse({
    status: 422,
    description: 'Código inválido o vencido, o la contraseña no cumple las reglas',
  })
  @Post('confirmar')
  @HttpCode(200)
  confirmar(@Body() cuerpo: ConfirmarCodigoDto) {
    return this.servicio.confirmar(
      cuerpo.email,
      cuerpo.codigo,
      cuerpo.clave,
      cuerpo.confirmarClave,
    );
  }
}
