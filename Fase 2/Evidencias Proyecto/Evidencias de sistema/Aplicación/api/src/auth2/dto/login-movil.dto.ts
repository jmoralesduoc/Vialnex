import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { Recortar } from '../../comun/recortar';



export class LoginMovilDto {
  @ApiProperty({ example: 'bodeguero.prueba@example.com' })
  @Recortar()
  @IsEmail({}, { message: 'El correo no tiene un formato válido' })
  @MaxLength(150)
  email: string;

  @ApiProperty({ example: 'vialnex2026' })
  @IsString()
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @MaxLength(100)
  clave: string;
}
