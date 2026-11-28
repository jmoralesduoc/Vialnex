import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { CODIGOS, conCodigo } from '../comun/codigos-error';

interface FilaMovil {
  id: string;
  nombre: string;
  email: string;
  password_hash: string;
  activo: boolean;
  movil: boolean;
  roles: string[];
  roles_moviles: string[];
  perfil_movil: string | null;
}

@Injectable()
export class MovilService {
  constructor(
    private readonly bd: BaseDatosService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Login de la aplicación móvil.
   *
   * Las validaciones van en este orden a propósito, porque cada mensaje
   * le dice al bodeguero algo distinto que puede hacer al respecto:
   *
   *   1. ¿Existe el correo?        -> «El usuario no existe»
   *   2. ¿La contraseña es válida? -> «Contraseña incorrecta»
   *   3. ¿La cuenta está activa?   -> «Cuenta desactivada»
   *   4. ¿Tiene movil = true?      -> «Solo habilitado para web»
   *   5. ¿Cuántos perfiles móviles? -> 0: sin rol · 2+: asignación múltiple
   *
   * Sobre el paso 1: decir «el usuario no existe» le confirma a quien
   * pruebe correos cuáles están registrados. Es un costo aceptable en
   * una aplicación interna donde los usuarios son conocidos y el
   * bodeguero necesita distinguir un correo mal escrito de una clave
   * equivocada. En la página web, que mira a internet, el mensaje sigue
   * siendo genérico.
   *
   * La contraseña se valida ANTES que las reglas de negocio: sin eso,
   * cualquiera con un correo podría averiguar qué rol tiene esa persona.
   */
  async ingresar(email: string, clave: string) {
    const fila = await this.bd.consultarUna<FilaMovil>(
      `SELECT u.id,
              u.nombre,
              u.email,
              u.password_hash,
              u.activo,
              u.movil,
              COALESCE(ARRAY(
                SELECT r.nombre FROM usuarios_roles ur
                  JOIN roles r ON r.id = ur.rol_id
                 WHERE ur.usuario_id = u.id
                 ORDER BY r.nombre
              ), ARRAY[]::VARCHAR[]) AS roles,
              -- Los roles que abren una pantalla en el teléfono. Sale
              -- de r.perfil_movil, no del nombre: hasta la petición 14
              -- esto comparaba contra el sufijo '/Movil', y ese sufijo
              -- rompía las funciones del esquema, que esperan 'bodega'
              -- y 'transporte' a secas.
              COALESCE(ARRAY(
                SELECT r.nombre FROM usuarios_roles ur
                  JOIN roles r ON r.id = ur.rol_id
                 WHERE ur.usuario_id = u.id
                   AND r.perfil_movil IS NOT NULL
                 ORDER BY r.nombre
              ), ARRAY[]::VARCHAR[]) AS roles_moviles,
              (
                SELECT r.perfil_movil FROM usuarios_roles ur
                  JOIN roles r ON r.id = ur.rol_id
                 WHERE ur.usuario_id = u.id AND r.perfil_movil IS NOT NULL
                 ORDER BY r.nombre LIMIT 1
              ) AS perfil_movil
         FROM usuarios u
        WHERE lower(u.email) = lower(btrim($1))`,
      [email],
    );

    // 1. El usuario existe
    if (!fila) {
      throw new NotFoundException(
        conCodigo(404, 'Not Found', 'El usuario no existe', CODIGOS.USUARIO_NO_EXISTE),
      );
    }

    // 2. La contraseña es correcta
    //
    // Una cuenta recién creada sin clave lleva una marca que no es un
    // hash válido, así que la comparación falla igual. Pero decirle
    // «contraseña incorrecta» a quien nunca tuvo una lo deja probando
    // claves que no existen: se le dice qué hacer.
    if (fila.password_hash.startsWith('$sin-clave$')) {
      throw new UnauthorizedException(
        conCodigo(
          401, 'Unauthorized',
          'Todavía no ha creado su contraseña. Use «Crear mi contraseña» en la pantalla de ingreso.',
          CODIGOS.CLAVE_NO_CREADA,
        ),
      );
    }
    if (!(await bcrypt.compare(clave, fila.password_hash))) {
      throw new UnauthorizedException(
        conCodigo(401, 'Unauthorized', 'Contraseña incorrecta', CODIGOS.CLAVE_INCORRECTA),
      );
    }

    // 3. La cuenta está activa
    if (!fila.activo) {
      throw new ForbiddenException(
        conCodigo(
          403, 'Forbidden',
          'La cuenta está desactivada. Contacte al administrador.',
          CODIGOS.CUENTA_DESACTIVADA,
        ),
      );
    }

    // 4. Está habilitado para la aplicación móvil
    if (!fila.movil) {
      throw new ForbiddenException(
        conCodigo(
          403, 'Forbidden',
          'Usuario solamente habilitado para web',
          CODIGOS.SOLO_WEB,
        ),
      );
    }

    // 5. Tiene exactamente un rol móvil
    if (fila.roles_moviles.length === 0) {
      throw new ForbiddenException(
        conCodigo(
          403, 'Forbidden',
          'El usuario no tiene un rol habilitado para la aplicación móvil. ' +
            'Avise al administrador.',
          CODIGOS.SIN_ROL_MOVIL,
        ),
      );
    }
    if (fila.roles_moviles.length > 1) {
      // La aplicación abre una pantalla distinta según el rol: con dos
      // no sabría cuál mostrar. Se corrige en la administración de
      // usuarios, no acá.
      throw new ConflictException(
        conCodigo(
          409, 'Conflict',
          `Error de asignación múltiple: el usuario tiene ${fila.roles_moviles.length} ` +
            `roles móviles (${fila.roles_moviles.join(', ')}). Debe tener solo uno. ` +
            'Avise al administrador: no se puede resolver desde la aplicación.',
          CODIGOS.ROL_MOVIL_MULTIPLE,
        ),
      );
    }

    // La pantalla que abre la aplicación. Ya viene resuelta desde la
    // base, en r.perfil_movil: antes se obtenía recortándole el sufijo
    // al nombre del rol, y esa aritmética de cadenas se rompía con
    // cualquier rol que no siguiera la convención.
    const rolCompleto = fila.roles_moviles[0];
    const perfil = fila.perfil_movil ?? rolCompleto;

    this.bd
      .consultar('UPDATE usuarios SET ultimo_acceso_en = now() WHERE id = $1', [
        fila.id,
      ])
      .catch(() => {});

    const token = await this.jwt.signAsync({
      sub: String(fila.id),
      email: fila.email,
      roles: fila.roles,
      perfil,
      plataforma: 'movil',
    });

    return {
      token,
      usuario: {
        id: Number(fila.id),
        nombre: fila.nombre,
        email: fila.email,
        /** 'bodega' o 'conductor': decide la pantalla de inicio. */
        perfil,
        rolMovil: rolCompleto,
      },
    };
  }
}
