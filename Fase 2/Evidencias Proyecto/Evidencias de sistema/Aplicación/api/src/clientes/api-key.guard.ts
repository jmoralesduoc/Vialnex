import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';

/**
 * Identifica DESDE DÓNDE llega cada petición: la página web o la
 * aplicación móvil.
 *
 * ---------------------------------------------------------------------
 * POR QUÉ EN EL .env Y NO EN UNA TABLA
 * ---------------------------------------------------------------------
 * Son dos clientes fijos que no cambian. Una tabla obligaría a crear
 * estructura en la base, y a leerla en cada petición para algo que no
 * varía nunca.
 *
 * Revocar la clave de la aplicación móvil es cambiar una línea del .env
 * y reiniciar el servicio: cinco segundos, sin tocar la base.
 *
 * ---------------------------------------------------------------------
 * QUÉ ES Y QUÉ NO ES
 * ---------------------------------------------------------------------
 * Son dos credenciales distintas que se usan juntas:
 *
 *   quién es la persona  ->  Authorization: Bearer <token>   (del login)
 *   desde dónde entra    ->  X-API-Key: <clave>              (fija)
 *
 * Lo que SÍ permite:
 *   - Revocar la aplicación móvil sin tocar la web, y al revés.
 *   - Limitar peticiones por separado a cada una.
 *   - Saber en los registros cuál de las dos hizo cada cosa.
 *
 * Lo que NO es: un secreto fuerte en el caso de la aplicación móvil.
 * Cualquier clave incrustada en un APK se extrae en minutos
 * descomprimiéndolo. La seguridad real está en el login del usuario.
 * Esto es identificación y control operativo, no autenticación.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly log = new Logger('ApiKey');

  /** hash de la clave -> plataforma */
  private readonly claves = new Map<string, string>();

  constructor(private readonly config: ConfigService) {
    const web = this.config.get<string>('API_KEY_WEB');
    const movil = this.config.get<string>('API_KEY_MOVIL');

    if (web) this.claves.set(this.resumen(web), 'web');
    if (movil) this.claves.set(this.resumen(movil), 'movil');

    if (!this.claves.size) {
      this.log.error(
        'No hay ninguna clave configurada. Defina API_KEY_WEB y API_KEY_MOVIL en el .env',
      );
    }
    if (web && web === movil) {
      this.log.warn(
        'La clave de la web y la de la aplicación móvil son iguales: ' +
          'no se puede revocar una sin revocar la otra',
      );
    }
  }

  /**
   * Se comparan los SHA-256 y no los textos.
   *
   * Comparar dos cadenas con === se detiene en el primer carácter
   * distinto, así que el tiempo de respuesta revela cuántos caracteres
   * iniciales acertó quien está probando. Comparando resúmenes de largo
   * fijo con timingSafeEqual, el tiempo es siempre el mismo.
   *
   * SHA-256 y no bcrypt: bcrypt demora unos 60 ms a propósito, lo que
   * acá significaría 16 peticiones por segundo. Para una clave larga y
   * aleatoria, que no es una contraseña humana, no hace falta.
   */
  private resumen(valor: string): string {
    return createHash('sha256').update(valor).digest('hex');
  }

  private coincide(a: string, b: string): boolean {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  }

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    const clave: string = req.headers['x-api-key'];

    if (!clave) {
      throw new UnauthorizedException(
        'Falta la cabecera X-API-Key que identifica la aplicación',
      );
    }

    const entrante = this.resumen(clave);
    let plataforma: string | null = null;
    for (const [guardado, p] of this.claves) {
      if (this.coincide(entrante, guardado)) {
        plataforma = p;
        break;
      }
    }

    if (!plataforma) {
      this.log.warn(
        `Clave de API rechazada desde ${req.ip} hacia ${req.method} ${req.url}`,
      );
      throw new UnauthorizedException('Clave de API no válida');
    }

    // Queda disponible para los controladores y para los registros
    req.cliente = { plataforma, codigo: plataforma };
    return true;
  }
}
