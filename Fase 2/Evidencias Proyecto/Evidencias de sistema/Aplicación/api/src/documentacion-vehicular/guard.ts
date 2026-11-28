import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { BaseDatosService } from '../base-datos/base-datos.service';

export function puedeDocumentacion(roles: string[], escritura: boolean): boolean {
  const permitidos = escritura ? ['administrador', 'jefe_flota']
    : ['administrador', 'jefe_flota', 'despachador'];
  return roles.some(r => permitidos.some(p => r === p || r === `${p}/Web`));
}

@Injectable()
export class DocumentacionGuard implements CanActivate {
  constructor(private readonly bd: BaseDatosService) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const roles = await this.bd.consultar<{ nombre: string }>(
      `SELECT r.nombre FROM "VialNex".usuarios_roles ur
       JOIN "VialNex".roles r ON r.id=ur.rol_id WHERE ur.usuario_id=$1`,
      [req.usuario.sub]);
    if (!puedeDocumentacion(roles.map(r => r.nombre), !['GET', 'HEAD'].includes(req.method)))
      throw new ForbiddenException('Su rol no permite esta operación documental');
    return true;
  }
}
