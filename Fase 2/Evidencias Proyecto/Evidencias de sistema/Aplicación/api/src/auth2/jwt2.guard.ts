import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable,
  SetMetadata, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { CODIGOS, conCodigo } from '../comun/codigos-error';

/** Marca un endpoint como accesible solo por ciertos roles. */
export const ROLES_CLAVE = 'roles_requeridos';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_CLAVE, roles);

/**
 * Exige token válido y, si el endpoint declara roles con @Roles(),
 * comprueba que el usuario tenga AL MENOS UNO de ellos.
 *
 * Es "al menos uno" y no "todos" porque los roles son alternativas, no
 * requisitos acumulativos: a una pantalla de despacho entran tanto el
 * despachador como el administrador.
 */
@Injectable()
export class Jwt2Guard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly bd: BaseDatosService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');

    if (tipo !== 'Bearer' || !token) {
      throw new UnauthorizedException(
        conCodigo(401, 'Unauthorized', 'Falta el token de acceso', CODIGOS.SIN_TOKEN),
      );
    }

    try {
      req.usuario = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException(
        conCodigo(401, 'Unauthorized', 'Token inválido o vencido', CODIGOS.TOKEN_INVALIDO),
      );
    }

    // El token es válido, pero ¿sigue vigente?
    //
    // Un JWT no se puede revocar: el servidor no lleva lista de sesiones
    // abiertas. Así que al cambiar la contraseña se guarda la fecha, y
    // acá se descarta todo token emitido antes de ese momento.
    //
    // Es el caso para el que existe la recuperación de contraseña:
    // alguien nota que otro entró a su cuenta y la cambia. Sin esta
    // comprobación, el token del intruso seguiría sirviendo las ocho
    // horas que le quedan, y cambiar la clave no habría servido de nada.
    await this.exigirTokenVigente(req.usuario);

    const requeridos = this.reflector.getAllAndOverride<string[]>(ROLES_CLAVE, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!requeridos?.length) return true;

    const suyos: string[] = req.usuario.roles ?? [];
    if (!suyos.some((r) => requeridos.includes(r))) {
      throw new ForbiddenException(
        `Requiere uno de estos roles: ${requeridos.join(', ')}`,
      );
    }
    return true;
  }

  private async exigirTokenVigente(payload: any) {
    const fila = await this.bd.consultarUna<{
      activo: boolean;
      clave_cambiada_en: Date | null;
    }>(
      'SELECT activo, clave_cambiada_en FROM usuarios WHERE id::text = $1',
      [String(payload.sub)],
    );

    // La cuenta se borró o se desactivó después de emitido el token.
    if (!fila || !fila.activo) {
      throw new UnauthorizedException(
        conCodigo(
          401, 'Unauthorized',
          'La sesión ya no es válida. Vuelva a iniciar sesión.',
          CODIGOS.SESION_INVALIDA,
        ),
      );
    }

    if (!fila.clave_cambiada_en) return; // nunca se cambió

    // Los dos lados se comparan al SEGUNDO, no al milisegundo.
    //
    // `iat` viene en segundos y redondeado hacia abajo. Comparado
    // contra un timestamp con milisegundos, un token recién emitido
    // parece anterior al cambio de contraseña y se invalida solo. Pasa
    // justo en el caso legítimo: la persona crea su clave con el código
    // y entra de inmediato, todo dentro del mismo segundo.
    //
    // Queda una ventana de un segundo —un token emitido en el mismo
    // segundo del cambio sobrevive— y es inevitable con la resolución
    // de `iat`. Un segundo no es una superficie de ataque; romper la
    // recuperación de contraseña sí sería un problema real.
    const emitidoSeg = Number(payload.iat ?? 0);
    const cambiadoSeg = Math.floor(fila.clave_cambiada_en.getTime() / 1000);
    if (emitidoSeg < cambiadoSeg) {
      throw new UnauthorizedException(
        conCodigo(
          401, 'Unauthorized',
          'La contraseña cambió. Vuelva a iniciar sesión.',
          CODIGOS.CLAVE_CAMBIADA,
        ),
      );
    }
  }
}
