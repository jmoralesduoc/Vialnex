import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CrearPersonalDto {
  @ApiProperty({
    example: 3,
    description: 'La cuenta a la que pertenece la ficha. Debe existir.',
  })
  @IsInt()
  usuario_id!: number;

  @ApiProperty({
    example: 'Conductor',
    description: 'Obligatorio en la base. Conductor, bodeguero, etc.',
  })
  @IsString()
  @MaxLength(80)
  cargo!: string;

  @ApiPropertyOptional({ example: 'A-2' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  licencia?: string;

  @ApiPropertyOptional({ example: '2028-03-15' })
  @IsOptional()
  @IsDateString()
  licencia_vence?: string;

  @ApiPropertyOptional({
    example: 3,
    description:
      'El camión que suele llevar. Solo se usa para proponerlo al ' +
      'crear la ruta; el que vale es el de la ruta.',
  })
  @IsOptional()
  @IsInt()
  vehiculo_habitual_id?: number;
}

export class ModificarPersonalDto {
  @ApiPropertyOptional({ example: 'Conductor' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  cargo?: string;

  @ApiPropertyOptional({ example: 'A-2' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  licencia?: string;

  @ApiPropertyOptional({ example: '2028-03-15' })
  @IsOptional()
  @IsDateString()
  licencia_vence?: string;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsInt()
  vehiculo_habitual_id?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
