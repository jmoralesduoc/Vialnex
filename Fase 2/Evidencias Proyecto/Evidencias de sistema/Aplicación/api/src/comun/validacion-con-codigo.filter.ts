import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';

import { CODIGOS } from './codigos-error';

/**
 * Agrega `codigo: DATOS_INVALIDOS` a los 400 que no traen código.
 *
 * El ValidationPipe global responde sus 400 sin `codigo`, así que un
 * cuerpo inválido llega al cliente sin nada por qué ramificar. Este
 * filtro se aplica por ruta (@UseFilters), no global: ponerlo en
 * main.ts cambiaría la respuesta de todos los endpoints a la vez, y eso
 * es una decisión aparte.
 *
 * Si el 400 ya trae su código (un errorConCodigo del servicio), se
 * respeta tal cual.
 */
@Catch(BadRequestException)
export class ValidacionConCodigoFilter implements ExceptionFilter {
  catch(e: BadRequestException, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const cuerpo = e.getResponse();
    const base: Record<string, any> =
      typeof cuerpo === 'string'
        ? { statusCode: 400, error: 'Bad Request', message: cuerpo }
        : { ...(cuerpo as Record<string, any>) };
    res.status(400).json({
      ...base,
      codigo: base.codigo ?? CODIGOS.DATOS_INVALIDOS,
    });
  }
}
