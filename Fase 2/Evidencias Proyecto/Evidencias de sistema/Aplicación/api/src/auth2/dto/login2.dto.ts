import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

import { Recortar } from '../../comun/recortar';

export class Login2Dto {
  @ApiProperty({ example: 'javier@vialnex.app', description: 'Correo del usuario' })
  @Recortar()
  @IsEmail({}, { message: 'El correo no tiene un formato válido' })
  @MaxLength(150)
  email: string;

  @ApiProperty({ example: 'vialnex2026', description: 'Contraseña' })
  @IsString()
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @MaxLength(100)
  clave: string;

  @ApiPropertyOptional({
    enum: ['web', 'movil'],
    description: 'Desde dónde se inicia sesión. Queda dentro del token firmado.',
  })
  @IsOptional()
  @IsIn(['web', 'movil'])
  plataforma?: 'web' | 'movil';
}

export class RespuestaLogin {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  token: string;

  @ApiProperty({
    example: {
      id: 1,
      nombre: 'Javier Morales',
      email: 'javier@vialnex.app',
      roles: ['administrador', 'despachador'],
      modulos: ['dashboard', 'ventas', 'ordenes', 'rutas', 'bodega'],
    },
    description:
      '`modulos` es la unión de los módulos de sus roles web, ya ' +
      'resuelta, para armar el menú sin una segunda petición. Vacío ' +
      'significa que entró bien y no tiene nada asignado: la pantalla ' +
      'debe decirlo, nunca rechazar el ingreso.',
  })
  usuario: {
    id: number;
    nombre: string;
    email: string;
    roles: string[];
    modulos: string[];
  };
}
