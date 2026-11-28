import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { BaseDatosService } from '../base-datos/base-datos.service';

interface FilaUsuario {
  id: string;
  nombre: string;
  email: string;
  password_hash: string;
  activo: boolean;
  web: boolean;
  roles: string[];
  modulos: string[];
}

@Injectable()
export class Auth2Service {
  constructor(
    private readonly bd: BaseDatosService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Login contra las tablas usuarios / roles / usuarios_roles.
   *
   * Dos diferencias con el esquema anterior:
   *
   *  1. Se entra con el CORREO, no con un nombre de usuario. La tabla
   *     usuarios no tiene columna de nombre de usuario.
   *
   *  2. Un usuario puede tener VARIOS roles, por la tabla puente. El
   *     token lleva un arreglo, no un texto. Javier, por ejemplo, es
   *     administrador y despachador al mismo tiempo.
   */
  async ingresar(email: string, clave: string, plataforma?: string) {
    const fila = await this.bd.consultarUna<FilaUsuario>(
      `SELECT u.id,
              u.nombre,
              u.email,
              u.password_hash,
              u.activo,
              u.web,
              COALESCE(
                ARRAY(
                  SELECT r.nombre
                    FROM usuarios_roles ur
                    JOIN roles r ON r.id = ur.rol_id
                   WHERE ur.usuario_id = u.id
                   ORDER BY r.nombre
                ),
                ARRAY[]::VARCHAR[]
              ) AS roles,
              -- Los módulos que esta persona abre en la página: la
              -- unión de los de sus roles web. Va en la respuesta del
              -- login para que el menú se arme sin una segunda
              -- petición, que es lo primero que haría la pantalla.
              COALESCE((
                SELECT array_agg(DISTINCT m)
                  FROM usuarios_roles ur
                  JOIN roles r ON r.id = ur.rol_id
                  CROSS JOIN LATERAL unnest(r.modulos) AS m
                 WHERE ur.usuario_id = u.id AND r.web
              ), ARRAY[]::TEXT[]) AS modulos
         FROM usuarios u
        WHERE lower(u.email) = lower(btrim($1))
          AND u.activo = TRUE`,
      [email],
    );

    // Mismo mensaje si el correo no existe o si la clave está mala:
    // distinguirlos le confirma a quien ataca qué correos están
    // registrados.
    const generico = 'Correo o contraseña incorrectos';

    if (!fila) {
      // Se compara igual contra un hash falso para que responder
      // "correo inexistente" demore lo mismo que "clave incorrecta".
      // Si no, el tiempo de respuesta delata qué correos existen.
      await bcrypt.compare(clave, '$2b$10$' + 'x'.repeat(53));
      throw new UnauthorizedException(generico);
    }

    if (!(await bcrypt.compare(clave, fila.password_hash))) {
      throw new UnauthorizedException(generico);
    }

    // Habilitado para la web.
    //
    // A diferencia del login móvil, acá el mensaje no dice cuál de las
    // dos cosas falló: la página web mira a internet y cualquier
    // mensaje distinto le confirma a quien prueba correos que ese
    // usuario existe. Adentro, en una red conocida, el móvil sí puede
    // permitirse ser específico.
    if (!fila.web) {
      throw new UnauthorizedException(generico);
    }

    // Un usuario sin ningún rol asignado no puede hacer nada, así que
    // es preferible decírselo acá que dejarlo entrar a una pantalla
    // vacía sin explicación.
    if (!fila.roles.length) {
      throw new UnauthorizedException(
        'Su cuenta no tiene roles asignados. Contacte al administrador.',
      );
    }

    // Se registra el ingreso. Va sin await a propósito: si la
    // escritura falla o demora, el usuario igual entra. Un dato de
    // seguimiento no puede impedir iniciar sesión.
    this.bd
      .consultar('UPDATE usuarios SET ultimo_acceso_en = now() WHERE id = $1', [
        fila.id,
      ])
      .catch(() => {
        /* queda en el log de BaseDatos */
      });

    const token = await this.jwt.signAsync({
      sub: String(fila.id),
      email: fila.email,
      roles: fila.roles,
      // Desde dónde se inició la sesión. Queda dentro del token firmado,
      // así que no se puede cambiar sin invalidarlo.
      plataforma: plataforma ?? null,
    });

    return {
      token,
      usuario: {
        id: Number(fila.id),
        nombre: fila.nombre,
        email: fila.email,
        roles: fila.roles,
        /**
         * Qué módulos ve en el menú. Si llega vacío, la persona entró
         * bien pero no tiene nada asignado: la pantalla tiene que
         * decirlo, no rechazar el ingreso. Un rechazo en el login se
         * lee como contraseña equivocada.
         */
        modulos: fila.modulos ?? [],
      },
    };
  }
}
