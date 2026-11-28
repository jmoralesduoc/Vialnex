import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { Recortar } from '../../comun/recortar';

export class SolicitarCodigoDto {
  @ApiProperty({ example: 'javier@vialnex.app' })
  @Recortar()
  @IsEmail({}, { message: 'El correo no tiene un formato válido' })
  @MaxLength(150)
  email: string;
}

export class ConfirmarCodigoDto {
  @ApiProperty({ example: 'javier@vialnex.app' })
  @Recortar()
  @IsEmail({}, { message: 'El correo no tiene un formato válido' })
  @MaxLength(150)
  email: string;

  @ApiProperty({ example: '482913', description: 'Los 6 dígitos del correo' })
  @Recortar()
  @IsString()
  // Solo @Matches: con @Length(6,6) además, un código de 4 dígitos
  // disparaba los dos y el usuario veía el mismo reclamo dos veces.
  @Matches(/^\d{6}$/, { message: 'El código son 6 dígitos, sin letras ni espacios' })
  codigo: string;

  @ApiProperty({ example: 'vialnex2026' })
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  clave: string;

  @ApiPropertyOptional({ example: 'vialnex2026' })
  @IsOptional()
  @IsString()
  confirmarClave?: string;
}

export class MensajeRespuesta {
  @ApiProperty({ example: 'Si el correo está registrado, le enviamos un código…' })
  mensaje: string;
}
